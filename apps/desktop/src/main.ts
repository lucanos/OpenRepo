import {
  connectionCandidates,
  suggestedRepositoryName,
  type ConnectionTransport,
} from "@openrepo/core";
import { resolveClientPreference } from "@openrepo/integrations";
import { parseRepoUri, type RepoIntent } from "@openrepo/protocol";
import { invoke } from "@tauri-apps/api/core";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { getCurrent, onOpenUrl } from "@tauri-apps/plugin-deep-link";
import "./styles.css";

interface IndexedRepository {
  path: string;
  remotes: Array<{ name: string; url: string }>;
}

type ClientHintPolicy = "honor" | "ignore";
type UnavailableClientPolicy = "fallback" | "ask" | "cancel";
type TransportPreference = "ssh-https" | "https-ssh";
type StatusTone = "neutral" | "success" | "error";

const root = document.querySelector<HTMLElement>("#app");
if (!root) throw new Error("Application root is missing.");

root.innerHTML = `
  <header class="app-header">
    <div class="brand">
      <span class="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 24 24" role="img">
          <path d="M8.5 15.5 15.5 8.5M7 18a4 4 0 0 1-2.8-6.8l3-3A4 4 0 0 1 12.8 8M17 6a4 4 0 0 1 2.8 6.8l-3 3A4 4 0 0 1 11.2 16" />
        </svg>
      </span>
      <div>
        <h1>OpenRepo</h1>
        <p>Open repository links in the tools you choose.</p>
      </div>
    </div>
    <div class="header-actions">
      <div class="client-badge"><span></span> SmartGit</div>
      <button id="open-settings" class="icon-button" type="button" aria-label="Open preferences" title="Preferences">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.6v-.2h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1Z" />
        </svg>
      </button>
    </div>
  </header>

  <section id="request" class="request-card" aria-live="polite">
    <div class="empty-state">
      <span class="empty-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <path d="M4 7.5h6l2 2h8v8.5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7.5Z" />
          <path d="M8 14h8M12 10v8" />
        </svg>
      </span>
      <p class="eyebrow">Ready</p>
      <h2>Open a repository link</h2>
      <p>Choose <strong>Open in OpenRepo</strong> on a repository page, or open any supported <code>repo:</code> link.</p>
    </div>
  </section>

  <dialog id="settings-dialog" class="settings-dialog" aria-labelledby="settings-title">
    <div class="dialog-shell">
      <header class="dialog-header">
        <div>
          <p class="eyebrow">OpenRepo</p>
          <h2 id="settings-title">Preferences</h2>
          <p>Repository discovery, connections and client behavior</p>
        </div>
        <button id="close-settings" class="icon-button" type="button" aria-label="Close preferences">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17" /></svg>
        </button>
      </header>
    <div class="settings-content">
      <div class="section-heading">
        <h3>Repository discovery</h3>
        <p>OpenRepo searches these folders for matching local clones.</p>
      </div>
      <label for="roots">Folders to scan</label>
      <textarea id="roots" rows="3" placeholder="C:\\Repos&#10;E:\\Projects"></textarea>
      <button id="add-root" class="text-button" type="button">+ Add a folder</button>

      <div class="settings-grid">
        <label>
          Preferred Git transport
          <select id="transport-preference">
            <option value="ssh-https">SSH, then HTTPS</option>
            <option value="https-ssh">HTTPS, then SSH</option>
          </select>
        </label>
        <label>
          Client hints in links
          <select id="client-hint-policy">
            <option value="honor">Honor preferred client</option>
            <option value="ignore">Use my default client</option>
          </select>
        </label>
        <label>
          If a preferred client is unavailable
          <select id="unavailable-client-policy">
            <option value="fallback">Use fallback or default</option>
            <option value="ask">Ask before falling back</option>
            <option value="cancel">Cancel the request</option>
          </select>
        </label>
        <label>
          SmartGit location
          <input id="smartgit-path" placeholder="Detected automatically" />
        </label>
      </div>

      <div class="settings-actions">
        <button id="save-settings" class="secondary" type="button">Save preferences</button>
        <p id="settings-status" class="inline-status" role="status" aria-live="polite"></p>
      </div>
    </div>
    </div>
  </dialog>

  <footer>
    Reference handler for the vendor-neutral <code>repo:</code> URI scheme
    <span aria-hidden="true">·</span> Open source
  </footer>
`;

const rootsInput = document.querySelector<HTMLTextAreaElement>("#roots")!;
const smartGitInput =
  document.querySelector<HTMLInputElement>("#smartgit-path")!;
const transportInput = document.querySelector<HTMLSelectElement>(
  "#transport-preference",
)!;
const clientHintInput = document.querySelector<HTMLSelectElement>(
  "#client-hint-policy",
)!;
const unavailableClientInput = document.querySelector<HTMLSelectElement>(
  "#unavailable-client-policy",
)!;
const requestPanel = document.querySelector<HTMLElement>("#request")!;
const settingsStatus =
  document.querySelector<HTMLParagraphElement>("#settings-status")!;
const settingsDialog =
  document.querySelector<HTMLDialogElement>("#settings-dialog")!;

rootsInput.value = localStorage.getItem("openrepo.roots") ?? "";
smartGitInput.value = localStorage.getItem("openrepo.smartgit") ?? "";
transportInput.value =
  localStorage.getItem("openrepo.transport") ?? "ssh-https";
clientHintInput.value =
  localStorage.getItem("openrepo.client-hints") ?? "honor";
unavailableClientInput.value =
  localStorage.getItem("openrepo.unavailable-client") ?? "fallback";

document.querySelector("#open-settings")?.addEventListener("click", () => {
  settingsStatus.textContent = "";
  settingsStatus.className = "inline-status";
  settingsDialog.showModal();
});

document.querySelector("#close-settings")?.addEventListener("click", () => {
  settingsDialog.close();
});

settingsDialog.addEventListener("click", (event) => {
  if (event.target === settingsDialog) settingsDialog.close();
});

function configuredRoots(): string[] {
  return rootsInput.value
    .split(/\r?\n/u)
    .map((value) => value.trim())
    .filter(Boolean);
}

function preferredTransports(): ConnectionTransport[] {
  return (transportInput.value as TransportPreference) === "https-ssh"
    ? ["https", "ssh"]
    : ["ssh", "https"];
}

function saveSettings(): void {
  localStorage.setItem("openrepo.roots", rootsInput.value);
  localStorage.setItem("openrepo.smartgit", smartGitInput.value.trim());
  localStorage.setItem("openrepo.transport", transportInput.value);
  localStorage.setItem("openrepo.client-hints", clientHintInput.value);
  localStorage.setItem(
    "openrepo.unavailable-client",
    unavailableClientInput.value,
  );
}

function recordDiagnostic(message: string, tone: StatusTone): void {
  localStorage.setItem(
    "openrepo.last-diagnostic",
    JSON.stringify({ time: new Date().toISOString(), tone, message }),
  );
}

async function chooseDirectory(
  title: string,
  defaultPath?: string,
): Promise<string | null> {
  const selected = await openDialog({
    directory: true,
    multiple: false,
    title,
    ...(defaultPath ? { defaultPath } : {}),
  });
  return typeof selected === "string" ? selected : null;
}

document.querySelector("#add-root")?.addEventListener("click", async () => {
  try {
    const selected = await chooseDirectory(
      "Choose a folder containing repositories",
      configuredRoots()[0],
    );
    if (!selected) return;
    const roots = configuredRoots();
    if (!roots.includes(selected)) roots.push(selected);
    rootsInput.value = roots.join("\n");
    saveSettings();
    settingsStatus.textContent = "Folder added.";
    settingsStatus.className = "inline-status success";
  } catch (error) {
    settingsStatus.textContent = String(error);
    settingsStatus.className = "inline-status error";
  }
});

document.querySelector("#save-settings")?.addEventListener("click", () => {
  saveSettings();
  settingsStatus.textContent = "Preferences saved.";
  settingsStatus.className = "inline-status success";
});

function escapeHtml(value: string): string {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}

function setStatus(message: string, tone: StatusTone): void {
  recordDiagnostic(message, tone);
  const icon =
    tone === "success"
      ? `<path d="m7 12 3.2 3.2L17.5 8" />`
      : tone === "error"
        ? `<path d="M12 8v5M12 16.5v.5" />`
        : `<circle cx="12" cy="12" r="3" />`;
  requestPanel.innerHTML = `
    <div class="status-state ${tone}">
      <span class="status-icon" aria-hidden="true"><svg viewBox="0 0 24 24">${icon}</svg></span>
      <div>
        <p class="eyebrow">${tone === "error" ? "Needs attention" : tone === "success" ? "Complete" : "Working"}</p>
        <h2>${escapeHtml(message)}</h2>
      </div>
    </div>
  `;
}

function repositoryLabel(intent: RepoIntent): string {
  if (intent.locator) {
    const port = intent.locator.port ? `:${intent.locator.port}` : "";
    return `repo://${intent.locator.host}${port}/${intent.locator.path}`;
  }
  return intent.remote ?? "repository";
}

function endpointForIntent(intent: RepoIntent): string | undefined {
  if (intent.vcs && intent.vcs !== "git") return undefined;
  if (intent.remote) return intent.remote;
  if (!intent.locator) return undefined;
  return connectionCandidates(intent.locator, {
    ...(intent.vcs ? { vcs: intent.vcs } : {}),
    preferredTransports: preferredTransports(),
  })[0]?.endpoint;
}

function cloneRootDefault(): string {
  return (
    localStorage.getItem("openrepo.clone-root") ?? configuredRoots()[0] ?? ""
  );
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

function renderClientFallback(
  uri: string,
  requested: string,
  selected: string,
): void {
  requestPanel.innerHTML = `
    <div class="request-heading">
      <p class="eyebrow warning">Client unavailable</p>
      <h2>Open with ${escapeHtml(selected)} instead?</h2>
      <p><strong>${escapeHtml(requested)}</strong> is not installed or supported by this build.</p>
    </div>
    <button id="confirm-client-fallback" class="primary" type="button">Continue with ${escapeHtml(selected)}</button>
  `;
  requestPanel
    .querySelector("#confirm-client-fallback")
    ?.addEventListener("click", () => void handleRepoUri(uri, true));
}

function renderMultipleMatches(
  intent: RepoIntent,
  repositories: IndexedRepository[],
): void {
  requestPanel.innerHTML = `
    <div class="request-heading">
      <p class="eyebrow">Multiple local clones</p>
      <h2>Which working copy should OpenRepo use?</h2>
      <p>${escapeHtml(repositoryLabel(intent))}</p>
    </div>
    <div class="choices">
      ${repositories
        .map(
          (repository, index) => `
            <button class="repository-choice" data-index="${index}" type="button">
              <span class="folder-glyph" aria-hidden="true"></span>
              <span>${escapeHtml(repository.path)}</span>
              <span aria-hidden="true">→</span>
            </button>`,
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

function renderCloneFlow(intent: RepoIntent, remote: string): void {
  const name = suggestedRepositoryName(intent.locator ?? remote);
  const firstRoot = cloneRootDefault();
  requestPanel.innerHTML = `
    <div class="request-heading">
      <p class="eyebrow">Not found locally</p>
      <h2>Clone and open this repository</h2>
      <p>OpenRepo will create a local working copy, then open it in SmartGit.</p>
    </div>

    <div class="repository-summary">
      <span class="repo-glyph" aria-hidden="true">
        <svg viewBox="0 0 24 24"><circle cx="7" cy="5" r="2" /><circle cx="7" cy="19" r="2" /><circle cx="17" cy="12" r="2" /><path d="M7 7v10M9 7c5 0 3 5 6 5" /></svg>
      </span>
      <div>
        <strong>${escapeHtml(name)}</strong>
        <code>${escapeHtml(remote)}</code>
      </div>
      <span class="vcs-badge">Git</span>
    </div>

    <div class="clone-form">
      <label>
        <span>Save inside</span>
        <span class="input-with-button">
          <input id="clone-root" value="${escapeHtml(firstRoot)}" placeholder="Choose a destination folder" />
          <button id="browse-clone-root" class="browse-button" type="button">Browse…</button>
        </span>
        <small>The folder will be created if it does not exist.</small>
      </label>
      <div class="field-row">
        <label>
          <span>Repository folder</span>
          <input id="clone-folder" value="${escapeHtml(name)}" />
        </label>
        <label>
          <span>Git remote name</span>
          <input id="clone-remote-name" value="${escapeHtml(intent.remoteName)}" />
        </label>
      </div>
      <div class="destination-preview">
        <span>Destination</span>
        <code id="destination-preview"></code>
      </div>
    </div>

    <button id="confirm-clone" class="primary wide" type="button">
      <span>Clone and open in SmartGit</span><span aria-hidden="true">→</span>
    </button>
    <p id="clone-status" class="inline-status" role="status" aria-live="assertive"></p>
  `;

  const cloneRoot =
    requestPanel.querySelector<HTMLInputElement>("#clone-root")!;
  const folderName =
    requestPanel.querySelector<HTMLInputElement>("#clone-folder")!;
  const remoteName =
    requestPanel.querySelector<HTMLInputElement>("#clone-remote-name")!;
  const preview = requestPanel.querySelector<HTMLElement>(
    "#destination-preview",
  )!;

  const updatePreview = (): void => {
    const parent = cloneRoot.value.trim().replace(/[\\/]+$/u, "");
    const folder = folderName.value.trim();
    preview.textContent =
      parent && folder ? `${parent}\\${folder}` : "Choose a destination";
  };
  cloneRoot.addEventListener("input", () => {
    updatePreview();
    const value = cloneRoot.value.trim();
    if (value) localStorage.setItem("openrepo.clone-root", value);
  });
  folderName.addEventListener("input", updatePreview);
  updatePreview();

  requestPanel
    .querySelector("#browse-clone-root")
    ?.addEventListener("click", async () => {
      try {
        const selected = await chooseDirectory(
          "Choose where to save repositories",
          cloneRoot.value.trim() || undefined,
        );
        if (!selected) return;
        cloneRoot.value = selected;
        localStorage.setItem("openrepo.clone-root", selected);
        updatePreview();
      } catch (error) {
        const status =
          requestPanel.querySelector<HTMLParagraphElement>("#clone-status")!;
        status.textContent = String(error);
        status.className = "inline-status error";
      }
    });

  requestPanel
    .querySelector("#confirm-clone")
    ?.addEventListener("click", async () => {
      const button =
        requestPanel.querySelector<HTMLButtonElement>("#confirm-clone")!;
      const cloneStatus =
        requestPanel.querySelector<HTMLParagraphElement>("#clone-status")!;
      const destinationRoot = cloneRoot.value.trim();
      const repositoryFolder = folderName.value.trim();
      const gitRemoteName = remoteName.value.trim();
      if (!destinationRoot || !repositoryFolder || !gitRemoteName) {
        cloneStatus.textContent =
          "Choose a destination and provide the folder and remote names.";
        cloneStatus.className = "inline-status error";
        recordDiagnostic(cloneStatus.textContent, "error");
        return;
      }

      localStorage.setItem("openrepo.clone-root", destinationRoot);
      button.disabled = true;
      button.innerHTML = `<span class="spinner" aria-hidden="true"></span><span>Cloning repository…</span>`;
      cloneStatus.textContent =
        "This can take a moment. Authentication may open in another window.";
      cloneStatus.className = "inline-status neutral";
      recordDiagnostic(cloneStatus.textContent, "neutral");
      try {
        const destination = await invoke<string>("clone_repository", {
          remote,
          remoteName: gitRemoteName,
          root: destinationRoot,
          folderName: repositoryFolder,
          smartgitPath: smartGitInput.value.trim() || null,
        });
        setStatus(`Cloned and opened ${destination}.`, "success");
      } catch (error) {
        button.disabled = false;
        button.innerHTML = `<span>Try again</span><span aria-hidden="true">→</span>`;
        cloneStatus.textContent = String(error);
        cloneStatus.className = "inline-status error";
        recordDiagnostic(cloneStatus.textContent, "error");
      }
    });
}

async function handleRepoUri(
  uri: string,
  fallbackApproved = false,
): Promise<void> {
  let intent: RepoIntent;
  try {
    intent = parseRepoUri(uri);
  } catch (error) {
    setStatus(`Invalid repository link: ${String(error)}`, "error");
    return;
  }

  const hintPolicy = clientHintInput.value as ClientHintPolicy;
  const requestedClient = hintPolicy === "honor" ? intent.client : undefined;
  const client = resolveClientPreference(
    requestedClient,
    ["smartgit"],
    "smartgit",
  );
  if (!client.selected) {
    setStatus("No supported repository client is available.", "error");
    return;
  }
  if (
    requestedClient &&
    client.selected !== requestedClient &&
    !fallbackApproved
  ) {
    const policy = unavailableClientInput.value as UnavailableClientPolicy;
    if (policy === "cancel") {
      setStatus(
        `The requested client "${requestedClient}" is unavailable.`,
        "error",
      );
      return;
    }
    if (policy === "ask") {
      renderClientFallback(uri, requestedClient, client.selected);
      return;
    }
  }

  const remote = endpointForIntent(intent);
  if (!remote) {
    setStatus(
      `No installed VCS adapter can resolve ${repositoryLabel(intent)}${intent.vcs ? ` as ${intent.vcs}` : ""}.`,
      "error",
    );
    return;
  }

  saveSettings();
  setStatus(`Looking for ${repositoryLabel(intent)}…`, "neutral");
  let repositories: IndexedRepository[];
  try {
    repositories = await invoke("resolve_remote", {
      remote,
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
    renderCloneFlow(intent, remote);
  }
}

const isLocalPreview = ["127.0.0.1", "localhost"].includes(
  window.location.hostname,
);
const preview = isLocalPreview
  ? new URLSearchParams(window.location.search).get("preview")
  : null;

if (preview === "clone") {
  if (!localStorage.getItem("openrepo.clone-root")) {
    localStorage.setItem("openrepo.clone-root", "F:\\Repos");
  }
  const exampleUri =
    "repo:open?remote=https%3A%2F%2Fgithub.com%2Flucanos%2FOpenRepo.git&remote-name=origin";
  renderCloneFlow(
    parseRepoUri(exampleUri),
    "https://github.com/lucanos/OpenRepo.git",
  );
} else {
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
}
