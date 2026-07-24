export interface ProviderContext {
  provider: "github" | "bitbucket";
  locator: {
    host: string;
    path: string;
  };
  remote: string;
  remoteName: string;
  owner: string;
  repository: string;
}

const githubReservedOwners = new Set([
  "about",
  "account",
  "apps",
  "collections",
  "contact",
  "customer-stories",
  "enterprise",
  "events",
  "explore",
  "features",
  "issues",
  "login",
  "marketplace",
  "new",
  "notifications",
  "organizations",
  "orgs",
  "pricing",
  "pulls",
  "search",
  "security",
  "settings",
  "sponsors",
  "topics",
]);

function repositorySegments(url: URL): [string, string] | null {
  const segments = url.pathname
    .split("/")
    .filter(Boolean)
    .map((segment) => decodeURIComponent(segment));
  const owner = segments[0];
  const repository = segments[1]?.replace(/\.git$/iu, "");
  if (
    !owner ||
    !repository ||
    !/^[A-Za-z0-9_.-]+$/u.test(owner) ||
    !/^[A-Za-z0-9_.-]+$/u.test(repository)
  ) {
    return null;
  }
  return [owner, repository];
}

export function providerContextForUrl(url: URL): ProviderContext | null {
  const segments = repositorySegments(url);
  if (!segments) return null;
  const [owner, repository] = segments;

  if (url.hostname === "github.com") {
    if (githubReservedOwners.has(owner.toLowerCase())) return null;
    return {
      provider: "github",
      locator: {
        host: "github.com",
        path: `${owner}/${repository}.git`,
      },
      remote: `https://github.com/${owner}/${repository}.git`,
      remoteName: "github",
      owner,
      repository,
    };
  }
  if (url.hostname === "bitbucket.org") {
    return {
      provider: "bitbucket",
      locator: {
        host: "bitbucket.org",
        path: `${owner}/${repository}.git`,
      },
      remote: `https://bitbucket.org/${owner}/${repository}.git`,
      remoteName: "bitbucket",
      owner,
      repository,
    };
  }
  return null;
}
