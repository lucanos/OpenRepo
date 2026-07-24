import { invoke } from "@tauri-apps/api/core";
import { getCurrent, onOpenUrl } from "@tauri-apps/plugin-deep-link";
import { suggestedRepositoryName } from "@openrepo/core";
import { parseRepoUri, type RepoIntent } from "@openrepo/protocol";
import "./styles.css";

interface IndexedRepository {
  path: string;
  remotes: Array<{ name: string; url: string }>;
}

const root = document.querySelector<HTMLElement>("#app");
if (!root) throw new Error("Application root is missing.");

root.innerHTML = `
  <header>
    <span class="mark">OR</span>
    <div>
      <h1>OpenRepo</h1>
      <p>Repository links, routed your way.</p>
    </div>
  </header>
  <section class="card settings">
    <h2>Local repository roots</h2>
    <p>Enter one folder per line. OpenRepo scans only these folders.</p>
    <textarea id="roots" rows="3" placeholder="C:\\Repos&#10;D:\\Projects"></textarea>
    <label>
      SmartGit executable override
      <input id="smartgit-path" placeholder="Leave blank to auto-detect" />
    </label>
    <button id="save-settings" class="secondary">Save settings</button>
  </section>
  <section id="request" class="card">
    <h2>Ready for a repository link</h2>
    <p>Open a <code>repo:</code> link or use the browser extension.</p>
  </section>
  <footer>Reference handler for the vendor-neutral <code>repo:</code> scheme.</footer>
`;

const rootsInput = document.querySelector<HTMLTextAreaElement>("#roots")!;
const smartGitInput =
  document.querySelector<HTMLInputElement>("#smartgit-path")!;
const requestPanel = document.querySelector<HTMLElement>("#request")!;

rootsInput.value = localStorage.getItem("openrepo.roots") ?? "";
smartGitInput.value = localStorage.getItem("openrepo.smartgit") ?? "";

function configuredRoots(): string[] {
  return rootsInput.value
    .split(/\r?\n/u)
    .map((value) => value.trim())
    .filter(Boolean);
}

function saveSettings(): void {
  localStorage.setItem("openrepo.roots", rootsInput.value);
  localStorage.setItem("openrepo.smartgit", smartGitInput.value.trim());
}

document.querySelector("#save-settings")?.addEventListener("click", () => {
  saveSettings();
  setStatus("Settings saved.", "success");
});

function escapeHtml(value: string): string {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}

function setStatus(
  message: string,
  tone: "neutral" | "success" | "error",
): void {
  requestPanel.innerHTML = `<h2>Status</h2><p class="${tone}">${escapeHtml(message)}</p>`;
}

async function openRepository(path: string): Promise<void> {
  setStatus(`Opening ${path} in SmartGit…`, "neutral");
  try {
    await invoke("open_in_smartgit", {
      repositoryPath: path,
      smartgitPath: smartGitInput.value.trim() || null,
    });
    setStatus(`Opened ${path} in SmartGit.`, "success");
  } catch (error) {
    setStatus(String(error), "error");
  }
}

function renderMultipleMatches(
  intent: RepoIntent,
  repositories: IndexedRepository[],
): void {
  requestPanel.innerHTML = `
    <h2>Choose a local clone</h2>
    <p>More than one working copy matches <strong>${escapeHtml(intent.remote)}</strong>.</p>
    <div class="choices">
      ${repositories
        .map(
          (repository, index) =>
            `<button class="repository-choice" data-index="${index}">${escapeHtml(repository.path)}</button>`,
        )
        .join("")}
    </div>
  `;
  requestPanel
    .querySelectorAll<HTMLButtonElement>(".repository-choice")
    .forEach((button) => {
      button.addEventListener("click", () => {
        const selected = repositories[Number(button.dataset.index)];
        if (selected) void openRepository(selected.path);
      });
    });
}

function renderCloneFlow(intent: RepoIntent): void {
  const name = suggestedRepositoryName(intent.remote);
  const firstRoot = configuredRoots()[0] ?? "";
  requestPanel.innerHTML = `
    <h2>Clone this repository?</h2>
    <p>No matching local clone was found. Cloning never starts without confirmation.</p>
    <dl>
      <dt>Remote</dt><dd>${escapeHtml(intent.remote)}</dd>
      <dt>Suggested remote name</dt><dd>${escapeHtml(intent.remoteName)}</dd>
    </dl>
    <label>
      Destination root
      <input id="clone-root" value="${escapeHtml(firstRoot)}" placeholder="C:\\Repos" />
    </label>
    <label>
      Folder name
      <input id="clone-folder" value="${escapeHtml(name)}" />
    </label>
    <label>
      Git remote name
      <input id="clone-remote-name" value="${escapeHtml(intent.remoteName)}" />
    </label>
    <button id="confirm-clone">Clone and open in SmartGit</button>
  `;

  requestPanel
    .querySelector("#confirm-clone")
    ?.addEventListener("click", async () => {
      const cloneRoot = requestPanel
        .querySelector<HTMLInputElement>("#clone-root")!
        .value.trim();
      const folderName = requestPanel
        .querySelector<HTMLInputElement>("#clone-folder")!
        .value.trim();
      const remoteName = requestPanel
        .querySelector<HTMLInputElement>("#clone-remote-name")!
        .value.trim();
      if (!cloneRoot || !folderName || !remoteName) {
        setStatus(
          "Destination root, folder, and remote name are required.",
          "error",
        );
        return;
      }
      setStatus("Cloning repository…", "neutral");
      try {
        const destination = await invoke<string>("clone_repository", {
          remote: intent.remote,
          remoteName,
          root: cloneRoot,
          folderName,
          smartgitPath: smartGitInput.value.trim() || null,
        });
        setStatus(`Cloned and opened ${destination}.`, "success");
      } catch (error) {
        setStatus(String(error), "error");
      }
    });
}

async function handleRepoUri(uri: string): Promise<void> {
  let intent: RepoIntent;
  try {
    intent = parseRepoUri(uri);
  } catch (error) {
    setStatus(`Invalid repository link: ${String(error)}`, "error");
    return;
  }

  saveSettings();
  setStatus(`Looking for ${intent.remote}…`, "neutral");
  let repositories: IndexedRepository[];
  try {
    repositories = await invoke("resolve_remote", {
      remote: intent.remote,
      roots: configuredRoots(),
    });
  } catch (error) {
    setStatus(String(error), "error");
    return;
  }

  if (repositories.length === 1) {
    await openRepository(repositories[0]!.path);
  } else if (repositories.length > 1) {
    renderMultipleMatches(intent, repositories);
  } else {
    renderCloneFlow(intent);
  }
}

void getCurrent().then((urls) => {
  const uri = urls?.find((candidate) =>
    candidate.toLowerCase().startsWith("repo:"),
  );
  if (uri) void handleRepoUri(uri);
});

void onOpenUrl((urls) => {
  const uri = urls.find((candidate) =>
    candidate.toLowerCase().startsWith("repo:"),
  );
  if (uri) void handleRepoUri(uri);
});
