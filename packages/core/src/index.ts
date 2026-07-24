import type { RepositoryLocator } from "@openrepo/protocol";

export type ConnectionTransport = "ssh" | "https" | "git";

export interface NormalizedRepository {
  identity: string;
  host: string;
  repositoryPath: string;
  transport?: ConnectionTransport;
}

export interface ConnectionCandidate {
  transport: ConnectionTransport;
  endpoint: string;
}

export interface IndexedRepository {
  path: string;
  remotes: Array<{ name: string; url: string }>;
}

const scpLikePattern = /^(?:[A-Za-z0-9._-]+@)?([A-Za-z0-9.-]+):([^\\?#]+)$/u;
const knownGitSshHosts = new Set(["bitbucket.org", "github.com", "gitlab.com"]);

function normalizePath(path: string): string {
  const decoded = decodeURIComponent(path);
  return decoded
    .replace(/^\/+/u, "")
    .replace(/\/+$/u, "")
    .replace(/\.git$/iu, "");
}

function identity(host: string, repositoryPath: string): string {
  return `${host.toLowerCase()}/${repositoryPath.toLocaleLowerCase("en-US")}`;
}

export function normalizeRepositoryLocator(
  locator: RepositoryLocator,
): NormalizedRepository {
  const host = locator.host.toLowerCase();
  const repositoryPath = normalizePath(locator.path);
  if (!host || !repositoryPath) {
    throw new Error("Repository host or path is empty.");
  }
  const authority =
    locator.port === undefined ? host : `${host}:${locator.port}`;
  return {
    identity: identity(authority, repositoryPath),
    host: authority,
    repositoryPath,
  };
}

export function normalizeRemote(remote: string): NormalizedRepository {
  const scpLike = remote.includes("://") ? null : scpLikePattern.exec(remote);
  if (scpLike) {
    const host = scpLike[1]!.toLowerCase();
    const repositoryPath = normalizePath(scpLike[2]!);
    if (!repositoryPath) throw new Error("Remote repository path is empty.");
    return {
      identity: identity(host, repositoryPath),
      host,
      repositoryPath,
      transport: "ssh",
    };
  }

  const url = new URL(remote);
  const host = url.hostname.toLowerCase();
  const repositoryPath = normalizePath(url.pathname);
  if (!host || !repositoryPath) {
    throw new Error("Remote host or repository path is empty.");
  }
  const authority = url.port ? `${host}:${url.port}` : host;
  const transport =
    url.protocol === "https:"
      ? "https"
      : url.protocol === "git:"
        ? "git"
        : url.protocol === "ssh:"
          ? "ssh"
          : undefined;
  return {
    identity: identity(authority, repositoryPath),
    host: authority,
    repositoryPath,
    ...(transport ? { transport } : {}),
  };
}

export function remotesMatch(left: string, right: string): boolean {
  try {
    return normalizeRemote(left).identity === normalizeRemote(right).identity;
  } catch {
    return false;
  }
}

export function remoteMatchesLocator(
  remote: string,
  locator: RepositoryLocator,
): boolean {
  try {
    return (
      normalizeRemote(remote).identity ===
      normalizeRepositoryLocator(locator).identity
    );
  } catch {
    return false;
  }
}

export function findMatchingRepositories(
  repository: string | RepositoryLocator,
  repositories: readonly IndexedRepository[],
): IndexedRepository[] {
  return repositories.filter((localRepository) =>
    localRepository.remotes.some((candidate) =>
      typeof repository === "string"
        ? remotesMatch(repository, candidate.url)
        : remoteMatchesLocator(candidate.url, repository),
    ),
  );
}

export function connectionCandidates(
  locator: RepositoryLocator,
  options: {
    vcs?: string;
    preferredTransports?: readonly ConnectionTransport[];
  } = {},
): ConnectionCandidate[] {
  if (options.vcs && options.vcs !== "git") return [];

  const normalized = normalizeRepositoryLocator(locator);
  const path = locator.path.replace(/^\/+/u, "");
  const candidates = new Map<ConnectionTransport, string>();
  candidates.set("https", `https://${normalized.host}/${path}`);

  const bareHost = locator.host.toLowerCase();
  if (locator.port === undefined && knownGitSshHosts.has(bareHost)) {
    candidates.set("ssh", `git@${bareHost}:${path}`);
  }

  const order = options.preferredTransports ?? ["ssh", "https"];
  return order.flatMap((transport) => {
    const endpoint = candidates.get(transport);
    return endpoint ? [{ transport, endpoint }] : [];
  });
}

export function suggestedRepositoryName(
  repository: string | RepositoryLocator,
): string {
  const normalized =
    typeof repository === "string"
      ? normalizeRemote(repository)
      : normalizeRepositoryLocator(repository);
  const segments = normalized.repositoryPath.split("/");
  return segments.at(-1) ?? "repository";
}
