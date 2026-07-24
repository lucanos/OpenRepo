import { createRepoUri } from "@openrepo/protocol";
import { providerContextForUrl, type ProviderContext } from "./providers.js";

const CONTROL_ID = "openrepo-control";
const BUTTON_ID = "openrepo-button";
const CLIENT_ID = "openrepo-client";

const clients = [
  { id: "", name: "OpenRepo default" },
  { id: "smartgit", name: "SmartGit" },
  { id: "github-desktop", name: "GitHub Desktop" },
  { id: "gitkraken", name: "GitKraken" },
  { id: "tower", name: "Tower" },
  { id: "vscode", name: "VS Code" },
  { id: "vscode-copilot", name: "Copilot in VS Code" },
] as const;

function uriForContext(context: ProviderContext, client?: string): string {
  return createRepoUri({
    locator: context.locator,
    vcs: "git",
    remoteName: context.remoteName,
    ...(client ? { client } : {}),
  });
}

function updateControl(context: ProviderContext, control: HTMLElement): void {
  const button = control.querySelector<HTMLAnchorElement>(`#${BUTTON_ID}`);
  const client = control.querySelector<HTMLSelectElement>(`#${CLIENT_ID}`);
  if (!button || !client) return;

  const selected = clients.find((option) => option.id === client.value);
  button.href = uriForContext(context, selected?.id);
  button.textContent = selected?.id
    ? `Open in ${selected.name}`
    : "Open in OpenRepo";
  button.title = `Open ${context.owner}/${context.repository} using ${selected?.name ?? "your default repository client"}`;
  button.setAttribute("aria-label", button.title);
}

function createControl(context: ProviderContext): HTMLElement {
  const control = document.createElement("div");
  control.id = CONTROL_ID;

  const button = document.createElement("a");
  button.id = BUTTON_ID;

  const client = document.createElement("select");
  client.id = CLIENT_ID;
  client.title = "Preferred repository client";
  client.setAttribute("aria-label", client.title);
  for (const option of clients) {
    const element = document.createElement("option");
    element.value = option.id;
    element.textContent = option.name;
    client.append(element);
  }
  client.addEventListener("change", () => updateControl(context, control));

  control.append(button, client);
  updateControl(context, control);
  return control;
}

function mountControl(): void {
  const context = providerContextForUrl(new URL(window.location.href));
  const existing = document.getElementById(CONTROL_ID);

  if (!context) {
    existing?.remove();
    return;
  }

  if (existing) {
    const selected =
      existing.querySelector<HTMLSelectElement>(`#${CLIENT_ID}`)?.value ?? "";
    const replacement = createControl(context);
    const replacementSelect = replacement.querySelector<HTMLSelectElement>(
      `#${CLIENT_ID}`,
    );
    if (replacementSelect) replacementSelect.value = selected;
    updateControl(context, replacement);
    existing.replaceWith(replacement);
  } else {
    document.body.append(createControl(context));
  }
}

let previousUrl = "";
function syncForNavigation(): void {
  if (window.location.href === previousUrl) return;
  previousUrl = window.location.href;
  mountControl();
}

mountControl();
const observer = new MutationObserver(syncForNavigation);
observer.observe(document.documentElement, { childList: true, subtree: true });
window.addEventListener("popstate", syncForNavigation);
