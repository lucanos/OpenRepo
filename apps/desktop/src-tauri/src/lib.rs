use percent_encoding::percent_decode_str;
use regex::Regex;
use serde::Serialize;
use std::{
    collections::HashSet,
    fs,
    path::{Path, PathBuf},
    process::Command,
};
use tauri::Manager;
#[cfg(any(target_os = "linux", all(debug_assertions, windows)))]
use tauri_plugin_deep_link::DeepLinkExt;
use url::Url;

const MAX_SCAN_ENTRIES: usize = 50_000;
const MAX_SCAN_DEPTH: usize = 10;

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct GitRemote {
    name: String,
    url: String,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct IndexedRepository {
    path: String,
    remotes: Vec<GitRemote>,
}

fn normalized_remote(remote: &str) -> Result<(String, String), String> {
    if remote.len() > 2_048
        || remote.chars().any(char::is_control)
        || remote.contains('\\')
        || remote.contains('?')
        || remote.contains('#')
    {
        return Err("Remote contains a forbidden character or is too long.".into());
    }

    let scp = Regex::new(r"^(?:[A-Za-z0-9._-]+@)?([A-Za-z0-9.-]+):([^\\?#]+)$")
        .map_err(|error| error.to_string())?;
    let scp_captures = if remote.contains("://") {
        None
    } else {
        scp.captures(remote)
    };
    let (host, path) = if let Some(captures) = scp_captures {
        (
            captures[1].to_lowercase(),
            captures[2].trim_matches('/').to_string(),
        )
    } else {
        let parsed = Url::parse(remote).map_err(|_| "Remote is not a valid URL.")?;
        if !matches!(parsed.scheme(), "https" | "ssh" | "git") {
            return Err("Only HTTPS, SSH, Git, and SCP-like remotes are supported.".into());
        }
        if parsed.host_str().is_none() || parsed.password().is_some() {
            return Err("Remote host is missing or credentials are embedded.".into());
        }
        if parsed.scheme() == "https" && !parsed.username().is_empty() {
            return Err("HTTPS remotes must not contain embedded credentials.".into());
        }
        let decoded_path = percent_decode_str(parsed.path())
            .decode_utf8()
            .map_err(|_| "Remote path is not valid UTF-8.")?;
        let host = parsed.host_str().unwrap_or_default().to_lowercase();
        let authority = parsed
            .port()
            .map(|port| format!("{host}:{port}"))
            .unwrap_or(host);
        (authority, decoded_path.trim_matches('/').to_string())
    };

    let path = if path.to_lowercase().ends_with(".git") {
        path[..path.len() - 4].to_string()
    } else {
        path
    };
    if host.is_empty() || path.is_empty() {
        return Err("Remote host or repository path is empty.".into());
    }
    Ok((host, path.to_lowercase()))
}

fn git_output(repository: &Path, arguments: &[&str]) -> Option<String> {
    let output = Command::new("git")
        .arg("-C")
        .arg(command_path(repository))
        .args(arguments)
        .output()
        .ok()?;
    if !output.status.success() {
        return None;
    }
    String::from_utf8(output.stdout).ok()
}

fn repository_remotes(repository: &Path) -> Vec<GitRemote> {
    let Some(names) = git_output(repository, &["remote"]) else {
        return Vec::new();
    };
    names
        .lines()
        .filter_map(|name| {
            let name = name.trim();
            if name.is_empty() {
                return None;
            }
            let output = git_output(repository, &["remote", "get-url", "--all", name])?;
            Some(
                output
                    .lines()
                    .filter(|url| !url.trim().is_empty())
                    .map(|url| GitRemote {
                        name: name.to_string(),
                        url: url.trim().to_string(),
                    })
                    .collect::<Vec<_>>(),
            )
        })
        .flatten()
        .collect()
}

fn scan_root(root: &Path, repositories: &mut Vec<IndexedRepository>) -> Result<(), String> {
    let canonical_root = root
        .canonicalize()
        .map_err(|_| format!("Repository root does not exist: {}", root.display()))?;
    if !canonical_root.is_dir() {
        return Err(format!(
            "Repository root is not a folder: {}",
            root.display()
        ));
    }

    let mut stack = vec![(canonical_root, 0usize)];
    let mut entries_seen = 0usize;
    let mut found = HashSet::new();
    while let Some((directory, depth)) = stack.pop() {
        if entries_seen >= MAX_SCAN_ENTRIES {
            return Err("Repository scan stopped after 50,000 entries.".into());
        }
        entries_seen += 1;

        if directory.join(".git").exists() && found.insert(directory.clone()) {
            repositories.push(IndexedRepository {
                path: command_path(&directory).to_string_lossy().into_owned(),
                remotes: repository_remotes(&directory),
            });
        }
        if depth >= MAX_SCAN_DEPTH {
            continue;
        }

        let children = match fs::read_dir(&directory) {
            Ok(children) => children,
            Err(_) => continue,
        };
        for child in children.flatten() {
            let path = child.path();
            let name = child.file_name();
            if path.is_dir()
                && name != ".git"
                && name != "node_modules"
                && name != "target"
                && !path.is_symlink()
            {
                stack.push((path, depth + 1));
            }
        }
    }
    Ok(())
}

#[tauri::command]
fn resolve_remote(remote: String, roots: Vec<String>) -> Result<Vec<IndexedRepository>, String> {
    let target = normalized_remote(&remote)?;
    let mut repositories = Vec::new();
    for root in roots {
        scan_root(Path::new(&root), &mut repositories)?;
    }
    Ok(repositories
        .into_iter()
        .filter(|repository| {
            repository.remotes.iter().any(|candidate| {
                normalized_remote(&candidate.url)
                    .map(|normalized| normalized == target)
                    .unwrap_or(false)
            })
        })
        .collect())
}

fn smartgit_executable(override_path: Option<String>) -> Result<PathBuf, String> {
    if let Some(value) = override_path.filter(|value| !value.trim().is_empty()) {
        let path = PathBuf::from(value);
        if path.is_file() {
            return Ok(path);
        }
        return Err("The configured SmartGit executable does not exist.".into());
    }

    #[cfg(target_os = "windows")]
    let candidates = [
        r"C:\Program Files\SmartGit\bin\smartgit.exe",
        r"C:\Program Files (x86)\SmartGit\bin\smartgit.exe",
    ];
    #[cfg(target_os = "macos")]
    let candidates = ["/Applications/SmartGit.app/Contents/MacOS/SmartGit"];
    #[cfg(target_os = "linux")]
    let candidates = ["/usr/local/bin/smartgit", "/usr/bin/smartgit"];

    candidates
        .iter()
        .map(PathBuf::from)
        .find(|candidate| candidate.is_file())
        .ok_or_else(|| {
            "SmartGit was not found. Set its executable path in OpenRepo settings.".into()
        })
}

fn launch_smartgit(repository: &Path, override_path: Option<String>) -> Result<(), String> {
    let canonical = repository
        .canonicalize()
        .map_err(|_| "The repository path does not exist.")?;
    if !canonical.join(".git").exists() {
        return Err("The selected folder is not a Git working copy.".into());
    }
    let executable = smartgit_executable(override_path)?;
    Command::new(executable)
        .arg(command_path(&canonical))
        .spawn()
        .map_err(|error| format!("Could not start SmartGit: {error}"))?;
    Ok(())
}

fn prepare_clone_root(root: &str) -> Result<PathBuf, String> {
    let root = root.trim();
    if root.is_empty() {
        return Err("Choose a destination folder.".into());
    }

    let path = Path::new(root);
    if !path.is_absolute() {
        return Err("The destination folder must use an absolute path.".into());
    }
    if path.exists() && !path.is_dir() {
        return Err("The destination root is not a folder.".into());
    }
    if !path.exists() {
        fs::create_dir_all(path)
            .map_err(|error| format!("Could not create the destination folder: {error}"))?;
    }

    path.canonicalize()
        .map_err(|error| format!("Could not access the destination folder: {error}"))
}

#[cfg(windows)]
fn command_path(path: &Path) -> PathBuf {
    let value = path.to_string_lossy();
    if let Some(unprefixed) = value.strip_prefix(r"\\?\UNC\") {
        return PathBuf::from(format!(r"\\{unprefixed}"));
    }
    if let Some(unprefixed) = value.strip_prefix(r"\\?\") {
        return PathBuf::from(unprefixed);
    }
    path.to_path_buf()
}

#[cfg(not(windows))]
fn command_path(path: &Path) -> PathBuf {
    path.to_path_buf()
}

#[tauri::command]
fn open_in_smartgit(repository_path: String, smartgit_path: Option<String>) -> Result<(), String> {
    launch_smartgit(Path::new(&repository_path), smartgit_path)
}

#[tauri::command]
fn clone_repository(
    remote: String,
    remote_name: String,
    root: String,
    folder_name: String,
    smartgit_path: Option<String>,
) -> Result<String, String> {
    normalized_remote(&remote)?;
    let remote_name_pattern =
        Regex::new(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$").map_err(|error| error.to_string())?;
    let folder_pattern =
        Regex::new(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$").map_err(|error| error.to_string())?;
    if !remote_name_pattern.is_match(&remote_name) {
        return Err("The remote name is invalid.".into());
    }
    if !folder_pattern.is_match(&folder_name) {
        return Err("The folder name is invalid.".into());
    }

    let canonical_root = prepare_clone_root(&root)?;
    let destination = canonical_root.join(folder_name);
    if destination.exists() {
        return Err("The destination already exists.".into());
    }
    let git_destination = command_path(&destination);

    let output = Command::new("git")
        .arg("clone")
        .arg("--origin")
        .arg(&remote_name)
        .arg("--")
        .arg(&remote)
        .arg(&git_destination)
        .output()
        .map_err(|error| format!("Could not start Git: {error}"))?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        let detail = stderr.trim();
        return Err(if detail.is_empty() {
            format!("Git clone failed with status {}.", output.status)
        } else {
            format!("Git clone failed: {detail}")
        });
    }

    launch_smartgit(&destination, smartgit_path)?;
    Ok(command_path(&destination).to_string_lossy().into_owned())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|_app| {
            #[cfg(any(target_os = "linux", all(debug_assertions, windows)))]
            _app.deep_link()
                .register_all()
                .map_err(Box::<dyn std::error::Error>::from)?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            resolve_remote,
            open_in_smartgit,
            clone_repository
        ])
        .run(tauri::generate_context!())
        .expect("error while running OpenRepo");
}

#[cfg(test)]
mod tests {
    use super::{normalized_remote, prepare_clone_root};
    use std::{
        fs,
        time::{SystemTime, UNIX_EPOCH},
    };

    #[test]
    fn normalizes_transport_variants_to_one_identity() {
        let expected = ("github.com".to_string(), "acme/project".to_string());
        for remote in [
            "https://github.com/acme/project.git",
            "ssh://git@github.com/acme/project.git",
            "git@github.com:acme/project.git",
            "git://github.com/acme/project.git",
        ] {
            assert_eq!(normalized_remote(remote).unwrap(), expected);
        }
    }

    #[test]
    fn rejects_https_credentials() {
        assert!(normalized_remote("https://user:secret@example.com/acme/project.git").is_err());
    }

    #[test]
    fn creates_a_missing_clone_root() {
        let unique = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let root = std::env::temp_dir()
            .join(format!(
                "openrepo-clone-root-{}-{unique}",
                std::process::id()
            ))
            .join("nested");

        let prepared = prepare_clone_root(root.to_str().unwrap()).unwrap();

        assert!(prepared.is_dir());
        fs::remove_dir_all(root.parent().unwrap()).unwrap();
    }

    #[test]
    fn rejects_a_relative_clone_root() {
        assert!(prepare_clone_root("relative/path").is_err());
    }

    #[cfg(windows)]
    #[test]
    fn removes_windows_extended_path_prefix_for_child_processes() {
        use super::command_path;
        use std::path::PathBuf;

        assert_eq!(
            command_path(PathBuf::from(r"\\?\F:\Repos\OpenRepo").as_path()),
            PathBuf::from(r"F:\Repos\OpenRepo")
        );
        assert_eq!(
            command_path(PathBuf::from(r"\\?\UNC\server\share\Repo").as_path()),
            PathBuf::from(r"\\server\share\Repo")
        );
    }
}
