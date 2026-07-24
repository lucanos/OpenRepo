export const MAX_URI_LENGTH = 8_192;
export const MAX_VALUE_LENGTH = 2_048;

export const coreParameterNames = [
  "remote",
  "remote-name",
  "vcs",
  "client",
  "branch",
  "tag",
  "commit",
  "path",
  "line",
] as const;

export type RepoAction = "open";

export interface RepositoryLocator {
  host: string;
  path: string;
  port?: number;
}

export interface ExtensionParameter {
  name: string;
  values: string[];
}

export interface RepoIntent {
  action: RepoAction;
  remoteName: string;
  extensions: ExtensionParameter[];
  locator?: RepositoryLocator;
  remote?: string;
  vcs?: string;
  client?: string;
  branch?: string;
  tag?: string;
  commit?: string;
  path?: string;
  line?: number;
}

export interface CreateRepoIntent {
  locator?: RepositoryLocator;
  remote?: string;
  remoteName?: string;
  vcs?: string;
  client?: string;
  branch?: string;
  tag?: string;
  commit?: string;
  path?: string;
  line?: number;
  extensions?: ExtensionParameter[];
}

export class RepoUriError extends Error {
  constructor(
    message: string,
    readonly code:
      | "invalid-scheme"
      | "invalid-shape"
      | "unsupported-action"
      | "missing-repository"
      | "duplicate-parameter"
      | "invalid-parameter"
      | "ambiguous-revision"
      | "too-long",
  ) {
    super(message);
    this.name = "RepoUriError";
  }
}

const coreParameterSet = new Set<string>(coreParameterNames);
const controlCharacters = /[\u0000-\u001f\u007f]/u;
const remoteNamePattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/u;
const identifierPattern = /^[a-z0-9][a-z0-9-]{0,63}$/u;
const scpLikeRemotePattern =
  /^(?:[A-Za-z0-9._-]+@)?([A-Za-z0-9.-]+):([^\\?#]+)$/u;
const forbiddenEndpointSchemes = new Set([
  "data:",
  "file:",
  "javascript:",
  "repo:",
]);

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

function validateEndpoint(remote: string): void {
  if (remote.includes("\\") || remote.includes("?") || remote.includes("#")) {
    throw new RepoUriError(
      "The remote endpoint must not contain backslashes, a query, or a fragment.",
      "invalid-parameter",
    );
  }

  if (!remote.includes("://") && scpLikeRemotePattern.test(remote)) return;

  let parsed: URL;
  try {
    parsed = new URL(remote);
  } catch {
    throw new RepoUriError(
      "The remote endpoint is not a supported absolute URI.",
      "invalid-parameter",
    );
  }

  if (forbiddenEndpointSchemes.has(parsed.protocol) || !parsed.hostname) {
    throw new RepoUriError(
      "The remote endpoint uses a forbidden scheme or has no host.",
      "invalid-parameter",
    );
  }
  if (parsed.password || (parsed.protocol === "https:" && parsed.username)) {
    throw new RepoUriError(
      "The remote endpoint must not contain embedded credentials.",
      "invalid-parameter",
    );
  }
}

function validateRelativePath(path: string): void {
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

function validateLocatorPath(path: string): void {
  if (!path) {
    throw new RepoUriError(
      "A hierarchical repository locator requires a path.",
      "missing-repository",
    );
  }
  validateRelativePath(path);
}

function collectExtensions(params: URLSearchParams): ExtensionParameter[] {
  const names = [...new Set(params.keys())].filter(
    (name) => !coreParameterSet.has(name),
  );
  return names.flatMap((name) => {
    if (
      !name ||
      name.length > 128 ||
      controlCharacters.test(name) ||
      name === "__proto__"
    ) {
      return [];
    }
    const values = params
      .getAll(name)
      .filter(
        (value) =>
          value.length <= MAX_VALUE_LENGTH && !controlCharacters.test(value),
      );
    return values.length > 0 ? [{ name, values }] : [];
  });
}

function parseParameters(
  params: URLSearchParams,
): Omit<RepoIntent, "action" | "locator"> {
  const remote = singleValue(params, "remote");
  if (remote) validateEndpoint(remote);

  const remoteName = singleValue(params, "remote-name") ?? "origin";
  if (!remoteNamePattern.test(remoteName)) {
    throw new RepoUriError(
      '"remote-name" must be a conservative local remote alias.',
      "invalid-parameter",
    );
  }

  const vcs = singleValue(params, "vcs");
  const client = singleValue(params, "client");
  if (vcs && !identifierPattern.test(vcs)) {
    throw new RepoUriError(
      '"vcs" must be a lowercase hyphenated identifier.',
      "invalid-parameter",
    );
  }
  if (client && !identifierPattern.test(client)) {
    throw new RepoUriError(
      '"client" must be a lowercase hyphenated identifier.',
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
  if (path) validateRelativePath(path);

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
    remoteName,
    extensions: collectExtensions(params),
    ...(remote ? { remote } : {}),
    ...(vcs ? { vcs } : {}),
    ...(client ? { client } : {}),
    ...(branch ? { branch } : {}),
    ...(tag ? { tag } : {}),
    ...(commit ? { commit } : {}),
    ...(path ? { path } : {}),
    ...(line !== undefined ? { line } : {}),
  };
}

function parseHierarchicalUri(input: string): RepoIntent {
  const rawHierarchy = input.slice("repo://".length).split(/[?#]/u, 1)[0] ?? "";
  const rawPath = rawHierarchy.slice(rawHierarchy.indexOf("/") + 1);
  try {
    if (
      decodeURIComponent(rawPath)
        .split("/")
        .some((segment) => segment === "." || segment === "..")
    ) {
      throw new RepoUriError(
        "Repository locators must not contain dot segments.",
        "invalid-parameter",
      );
    }
  } catch (error) {
    if (error instanceof RepoUriError) throw error;
    throw new RepoUriError(
      "The repository path contains invalid percent encoding.",
      "invalid-parameter",
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(input);
  } catch {
    throw new RepoUriError(
      "The hierarchical repository locator is invalid.",
      "invalid-shape",
    );
  }
  if (
    parsed.protocol.toLowerCase() !== "repo:" ||
    !parsed.hostname ||
    parsed.username ||
    parsed.password
  ) {
    throw new RepoUriError(
      "A repository locator requires a host and must not contain user information.",
      "invalid-shape",
    );
  }

  let path: string;
  try {
    path = decodeURIComponent(parsed.pathname).replace(/^\/+/u, "");
  } catch {
    throw new RepoUriError(
      "The repository path contains invalid percent encoding.",
      "invalid-parameter",
    );
  }
  validateLocatorPath(path);

  const port = parsed.port ? Number(parsed.port) : undefined;
  return {
    action: "open",
    locator: {
      host: parsed.hostname.toLowerCase(),
      path,
      ...(port !== undefined ? { port } : {}),
    },
    ...parseParameters(parsed.searchParams),
  };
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

  const schemeSpecific = input.slice(5);
  if (schemeSpecific.startsWith("//")) return parseHierarchicalUri(input);

  const questionMark = schemeSpecific.indexOf("?");
  if (questionMark < 0) {
    throw new RepoUriError(
      "An endpoint-form URI requires a query containing remote.",
      "missing-repository",
    );
  }

  const actionText = schemeSpecific.slice(0, questionMark).toLowerCase();
  if (actionText !== "" && actionText !== "open") {
    throw new RepoUriError(
      `Unsupported repo: action "${actionText}".`,
      "unsupported-action",
    );
  }

  const parameters = parseParameters(
    new URLSearchParams(schemeSpecific.slice(questionMark + 1)),
  );
  if (!parameters.remote) {
    throw new RepoUriError(
      'The endpoint form requires the "remote" parameter.',
      "missing-repository",
    );
  }
  return { action: "open", ...parameters };
}

function appendParameters(
  params: URLSearchParams,
  intent: CreateRepoIntent,
): void {
  if (intent.remote) params.set("remote", intent.remote);
  if (intent.remoteName) params.set("remote-name", intent.remoteName);
  if (intent.vcs) params.set("vcs", intent.vcs);
  if (intent.client) params.set("client", intent.client);
  if (intent.branch) params.set("branch", intent.branch);
  if (intent.tag) params.set("tag", intent.tag);
  if (intent.commit) params.set("commit", intent.commit);
  if (intent.path) params.set("path", intent.path);
  if (intent.line !== undefined) params.set("line", String(intent.line));
  for (const extension of intent.extensions ?? []) {
    for (const value of extension.values) params.append(extension.name, value);
  }
}

export function createRepoUri(
  intent: CreateRepoIntent,
  options: { shorthand?: boolean } = {},
): string {
  const params = new URLSearchParams();
  appendParameters(params, intent);

  let uri: string;
  if (intent.locator) {
    const port =
      intent.locator.port === undefined ? "" : `:${intent.locator.port}`;
    const path = intent.locator.path
      .split("/")
      .map((segment) => encodeURIComponent(segment))
      .join("/");
    uri = `repo://${intent.locator.host}${port}/${path}`;
    const query = params.toString();
    if (query) uri += `?${query}`;
  } else {
    uri = `repo:${options.shorthand ? "" : "open"}?${params.toString()}`;
  }

  parseRepoUri(uri);
  return uri;
}
