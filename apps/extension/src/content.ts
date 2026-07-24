import { createRepoUri } from "@openrepo/protocol";
import { providerContextForUrl } from "./providers.js";

const BUTTON_ID = "openrepo-button";

function mountButton(): void {
  const context = providerContextForUrl(new URL(window.location.href));
  const existing = document.getElementById(BUTTON_ID);

  if (!context) {
    existing?.remove();
    return;
  }

  const uri = createRepoUri({
    remote: context.remote,
    remoteName: context.remoteName,
  });

  const button =
    existing instanceof HTMLAnchorElement
      ? existing
      : document.createElement("a");
  button.id = BUTTON_ID;
  button.href = uri;
  button.textContent = "Open in OpenRepo";
  button.title = `Open ${context.owner}/${context.repository} using your desktop repository handler`;
  button.setAttribute("aria-label", button.title);
  if (!button.isConnected) document.body.append(button);
}

let previousUrl = "";
function syncForNavigation(): void {
  if (window.location.href === previousUrl) return;
  previousUrl = window.location.href;
  mountButton();
}

mountButton();
const observer = new MutationObserver(syncForNavigation);
observer.observe(document.documentElement, { childList: true, subtree: true });
window.addEventListener("popstate", syncForNavigation);
