export const MAX_URI_LENGTH = 8_192;
export const MAX_VALUE_LENGTH = 2_048;

export const coreParameterNames = [
  "remote",
  "remote-name",
  "branch",
  "tag",
  "commit",
  "path",
  "line",
] as const;

export type RepoAction = "open";

export interface RepoIntent {
  action: RepoAction;
  remote: string;
  remoteName: string;
  branch?: string;
  tag?: string;
  commit?: string;
  path?: string;
  line?: number;
}

export class RepoUriError extends Error {
  constructor(
    message: string,
    readonly code:
      | "invalid-scheme"
      | "invalid-shape"
      | "unsupported-action"
      | "missing-remote"
      | "duplicate-parameter"
      | "invalid-parameter"
      | "ambiguous-revision"
      | "too-long",
  ) {
    super(message);
    this.name = "RepoUriError";
  }
}

const controlCharacters = /[\u0000-\u001f\u007f]/u;
const remoteNamePattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/u;
const scpLikeRemotePattern =
  /^(?:[A-Za-z0-9._-]+@)?([A-Za-z0-9.-]+):([^\\?#]+)$/u;

function singleValue(
  params: URLSearchParams,
  name: string,
): string | undefined {
  const values = params.getAll(name);
  if (values.length > 1) {
    throw new RepoUriError(
      `Parameter "${name}" must not be repeated.`,
      "duplicate-parameter",
    );
  }
  const value = values[0];
  if (value === undefined) return undefined;
  if (
    value.length === 0 ||
    value.length > MAX_VALUE_LENGTH ||
    controlCharacters.test(value)
  ) {
    throw new RepoUriError(
      `Parameter "${name}" is empty, too long, or contains a control character.`,
      "invalid-parameter",
    );
  }
  return value;
}

function validateRemote(remote: string): void {
  if (remote.includes("\\") || remote.includes("?") || remote.includes("#")) {
    throw new RepoUriError(
      "The remote must not contain backslashes, a query, or a fragment.",
      "invalid-parameter",
    );
  }

  if (!remote.includes("://") && scpLikeRemotePattern.test(remote)) return;

  let parsed: URL;
  try {
    parsed = new URL(remote);
  } catch {
    throw new RepoUriError(
      "The remote is not a supported Git URL.",
      "invalid-parameter",
    );
  }

  if (!["https:", "ssh:", "git:"].includes(parsed.protocol)) {
    throw new RepoUriError(
      "Only HTTPS, SSH, Git, and SCP-like remotes are supported.",
      "invalid-parameter",
    );
  }
  if (!parsed.hostname || parsed.password) {
    throw new RepoUriError(
      "The remote host is missing or the remote contains a password.",
      "invalid-parameter",
    );
  }
  if (parsed.protocol === "https:" && parsed.username) {
    throw new RepoUriError(
      "HTTPS remotes must not contain embedded credentials.",
      "invalid-parameter",
    );
  }
}

function validateRepositoryPath(path: string): void {
  const segments = path.split("/");
  if (
    path.startsWith("/") ||
    path.startsWith("\\") ||
    /^[A-Za-z]:/u.test(path) ||
    path.includes("\\") ||
    segments.some((segment) => segment === ".." || segment === "")
  ) {
    throw new RepoUriError(
      "The path must be a normalized repository-relative path.",
      "invalid-parameter",
    );
  }
}

export function parseRepoUri(input: string): RepoIntent {
  if (input.length > MAX_URI_LENGTH) {
    throw new RepoUriError("The URI exceeds 8,192 characters.", "too-long");
  }
  if (!input.toLowerCase().startsWith("repo:")) {
    throw new RepoUriError("Expected the repo: scheme.", "invalid-scheme");
  }
  if (input.includes("#")) {
    throw new RepoUriError("Fragments are not supported.", "invalid-shape");
  }

  const opaque = input.slice(5);
  if (opaque.startsWith("//")) {
    throw new RepoUriError(
      "Hierarchical repo:// URIs are not part of this specification.",
      "invalid-shape",
    );
  }

  const questionMark = opaque.indexOf("?");
  if (questionMark < 0) {
    throw new RepoUriError(
      "A query containing remote is required.",
      "missing-remote",
    );
  }

  const actionText = opaque.slice(0, questionMark).toLowerCase();
  if (actionText !== "" && actionText !== "open") {
    throw new RepoUriError(
      `Unsupported repo: action "${actionText}".`,
      "unsupported-action",
    );
  }

  const params = new URLSearchParams(opaque.slice(questionMark + 1));
  const remote = singleValue(params, "remote");
  if (!remote) {
    throw new RepoUriError(
      'The required "remote" parameter is missing.',
      "missing-remote",
    );
  }
  validateRemote(remote);

  const remoteName = singleValue(params, "remote-name") ?? "origin";
  if (!remoteNamePattern.test(remoteName)) {
    throw new RepoUriError(
      '"remote-name" must be a conservative Git remote name.',
      "invalid-parameter",
    );
  }

  const branch = singleValue(params, "branch");
  const tag = singleValue(params, "tag");
  const commit = singleValue(params, "commit");
  if ([branch, tag, commit].filter(Boolean).length > 1) {
    throw new RepoUriError(
      "Only one of branch, tag, or commit may be supplied.",
      "ambiguous-revision",
    );
  }

  const path = singleValue(params, "path");
  if (path) validateRepositoryPath(path);

  const lineText = singleValue(params, "line");
  let line: number | undefined;
  if (lineText !== undefined) {
    if (!path || !/^[1-9][0-9]{0,8}$/u.test(lineText)) {
      throw new RepoUriError(
        '"line" must be a positive integer and requires "path".',
        "invalid-parameter",
      );
    }
    line = Number(lineText);
  }

  return {
    action: "open",
    remote,
    remoteName,
    ...(branch ? { branch } : {}),
    ...(tag ? { tag } : {}),
    ...(commit ? { commit } : {}),
    ...(path ? { path } : {}),
    ...(line !== undefined ? { line } : {}),
  };
}

export function createRepoUri(
  intent: Omit<RepoIntent, "action" | "remoteName"> & {
    remoteName?: string;
  },
  options: { shorthand?: boolean } = {},
): string {
  const params = new URLSearchParams();
  params.set("remote", intent.remote);
  if (intent.remoteName) params.set("remote-name", intent.remoteName);
  if (intent.branch) params.set("branch", intent.branch);
  if (intent.tag) params.set("tag", intent.tag);
  if (intent.commit) params.set("commit", intent.commit);
  if (intent.path) params.set("path", intent.path);
  if (intent.line !== undefined) params.set("line", String(intent.line));
  const uri = `repo:${options.shorthand ? "" : "open"}?${params.toString()}`;
  parseRepoUri(uri);
  return uri;
}
