import {
  connectionCandidates,
  suggestedRepositoryName,
  type ConnectionTransport,
} from "@openrepo/core";
import { resolveClientPreference } from "@openrepo/integrations";
import { parseRepoUri, type RepoIntent } from "@openrepo/protocol";
import { invoke } from "@tauri-apps/api/core";
import { getCurrent, onOpenUrl } from "@tauri-apps/plugin-deep-link";
import "./styles.css";

interface IndexedRepository {
  path: string;
  remotes: Array<{ name: string; url: string }>;
}

type ClientHintPolicy = "honor" | "ignore";
type UnavailableClientPolicy = "fallback" | "ask" | "cancel";
type TransportPreference = "ssh-https" | "https-ssh";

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
        <option value="ignore">Ignore and use my default</option>
      </select>
    </label>
    <label>
      If the preferred client is unavailable
      <select id="unavailable-client-policy">
        <option value="fallback">Use fallback or default</option>
        <option value="ask">Ask before falling back</option>
        <option value="cancel">Cancel the request</option>
      </select>
    </label>
    <label>
      SmartGit executable override
      <input id="smartgit-path" placeholder="Leave blank to auto-detect" />
    </label>
    <button id="save-settings" class="secondary">Save settings</button>
    <p id="settings-status" class="inline-status" role="status" aria-live="polite"></p>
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

rootsInput.value = localStorage.getItem("openrepo.roots") ?? "";
smartGitInput.value = localStorage.getItem("openrepo.smartgit") ?? "";
transportInput.value =
  localStorage.getItem("openrepo.transport") ?? "ssh-https";
clientHintInput.value =
  localStorage.getItem("openrepo.client-hints") ?? "honor";
unavailableClientInput.value =
  localStorage.getItem("openrepo.unavailable-client") ?? "fallback";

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

document.querySelector("#save-settings")?.addEventListener("click", () => {
  saveSettings();
  settingsStatus.textContent = "Settings saved.";
  settingsStatus.className = "inline-status success";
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
  localStorage.setItem(
    "openrepo.last-diagnostic",
    JSON.stringify({ time: new Date().toISOString(), tone, message }),
  );
  requestPanel.innerHTML = `<h2>Status</h2><p class="${tone}">${escapeHtml(message)}</p>`;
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
    <h2>Preferred client unavailable</h2>
    <p><strong>${escapeHtml(requested)}</strong> is not installed or supported by this OpenRepo build.</p>
    <button id="confirm-client-fallback">Continue with ${escapeHtml(selected)}</button>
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
    <h2>Choose a local clone</h2>
    <p>More than one working copy matches <strong>${escapeHtml(repositoryLabel(intent))}</strong>.</p>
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

function renderCloneFlow(intent: RepoIntent, remote: string): void {
  const name = suggestedRepositoryName(intent.locator ?? remote);
  const firstRoot = configuredRoots()[0] ?? "";
  requestPanel.innerHTML = `
    <h2>Clone this repository?</h2>
    <p>No matching local clone was found. Cloning never starts without confirmation.</p>
    <dl>
      <dt>Repository</dt><dd>${escapeHtml(repositoryLabel(intent))}</dd>
      <dt>Connection endpoint</dt><dd>${escapeHtml(remote)}</dd>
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
    <p id="clone-status" class="inline-status" role="status" aria-live="assertive"></p>
  `;

  requestPanel
    .querySelector("#confirm-clone")
    ?.addEventListener("click", async () => {
      const button =
        requestPanel.querySelector<HTMLButtonElement>("#confirm-clone")!;
      const cloneStatus =
        requestPanel.querySelector<HTMLParagraphElement>("#clone-status")!;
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
        cloneStatus.textContent =
          "Destination root, folder, and remote name are required.";
        cloneStatus.className = "inline-status error";
        localStorage.setItem(
          "openrepo.last-diagnostic",
          JSON.stringify({
            time: new Date().toISOString(),
            tone: "error",
            message: cloneStatus.textContent,
          }),
        );
        return;
      }
      button.disabled = true;
      button.textContent = "Cloning…";
      cloneStatus.textContent =
        "Cloning the repository. Authentication may open in another window.";
      cloneStatus.className = "inline-status neutral";
      localStorage.setItem(
        "openrepo.last-diagnostic",
        JSON.stringify({
          time: new Date().toISOString(),
          tone: "neutral",
          message: cloneStatus.textContent,
        }),
      );
      try {
        const destination = await invoke<string>("clone_repository", {
          remote,
          remoteName,
          root: cloneRoot,
          folderName,
          smartgitPath: smartGitInput.value.trim() || null,
        });
        setStatus(`Cloned and opened ${destination}.`, "success");
      } catch (error) {
        button.disabled = false;
        button.textContent = "Try clone again";
        cloneStatus.textContent = String(error);
        cloneStatus.className = "inline-status error";
        localStorage.setItem(
          "openrepo.last-diagnostic",
          JSON.stringify({
            time: new Date().toISOString(),
            tone: "error",
            message: cloneStatus.textContent,
          }),
        );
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
