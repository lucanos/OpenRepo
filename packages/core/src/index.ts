export interface NormalizedRemote {
  identity: string;
  host: string;
  repositoryPath: string;
  transport: "https" | "ssh" | "git";
}

export interface IndexedRepository {
  path: string;
  remotes: Array<{ name: string; url: string }>;
}

const scpLikePattern = /^(?:[A-Za-z0-9._-]+@)?([A-Za-z0-9.-]+):([^\\?#]+)$/u;

function normalizePath(path: string): string {
  const decoded = decodeURIComponent(path);
  return decoded
    .replace(/^\/+/u, "")
    .replace(/\/+$/u, "")
    .replace(/\.git$/iu, "");
}

export function normalizeRemote(remote: string): NormalizedRemote {
  const scpLike = remote.includes("://") ? null : scpLikePattern.exec(remote);
  if (scpLike) {
    const host = scpLike[1]!.toLowerCase();
    const repositoryPath = normalizePath(scpLike[2]!);
    if (!repositoryPath) throw new Error("Remote repository path is empty.");
    return {
      identity: `${host}/${repositoryPath}`,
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
  const transport =
    url.protocol === "https:"
      ? "https"
      : url.protocol === "git:"
        ? "git"
        : "ssh";
  return {
    identity: `${host}/${repositoryPath}`,
    host,
    repositoryPath,
    transport,
  };
}

export function remotesMatch(left: string, right: string): boolean {
  try {
    const a = normalizeRemote(left);
    const b = normalizeRemote(right);
    return (
      a.host === b.host &&
      a.repositoryPath.toLocaleLowerCase("en-US") ===
        b.repositoryPath.toLocaleLowerCase("en-US")
    );
  } catch {
    return false;
  }
}

export function findMatchingRepositories(
  remote: string,
  repositories: readonly IndexedRepository[],
): IndexedRepository[] {
  return repositories.filter((repository) =>
    repository.remotes.some((candidate) => remotesMatch(remote, candidate.url)),
  );
}

export function suggestedRepositoryName(remote: string): string {
  const normalized = normalizeRemote(remote);
  const segments = normalized.repositoryPath.split("/");
  return segments.at(-1) ?? "repository";
}
