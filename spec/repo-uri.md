# Repository URI Scheme (`repo:`) — draft 0.2

## Status

This document defines an implementation-neutral URI scheme for software
repositories of any version-control system. OpenRepo is a reference
implementation; no application has exclusive handling rights.

## URI forms

### Transport-neutral locator

The preferred form for the default `open` action is hierarchical:

```text
repo://authority/repository/path
```

For example:

```text
repo://github.com/openrepo/openrepo.git
```

The authority and path identify a repository independently of HTTPS, SSH, or
another VCS transport. The action is `open`. A receiver uses its local VCS,
host, transport, authentication, and client rules to resolve the locator.

User information is forbidden in the authority. Ports are permitted when they
are part of repository identity. Dot segments, fragments, empty paths, and
backslashes are forbidden.

### Explicit endpoint intent

The original endpoint form remains supported:

```text
repo:[action]?[parameters]
```

`open` is the default action, so these are synonymous:

```text
repo:?remote=https%3A%2F%2Fexample.com%2Fteam%2Fproject.git
repo:open?remote=https%3A%2F%2Fexample.com%2Fteam%2Fproject.git
```

The endpoint form requires `remote`. It is useful when a producer knows the
exact connection endpoint or the repository cannot be represented by a
conventional authority and path.

## Actions

`open`
: Locate an existing local working copy and open it. If none exists, a
receiver MAY offer an explicitly confirmed acquisition flow appropriate to
the selected VCS.

All other actions are reserved until specified. Receivers MUST reject unknown
actions rather than reinterpret them.

## Core parameters

`remote` (optional for a locator; required for endpoint form)
: An explicit VCS connection endpoint. The VCS adapter, not the generic URI
parser, determines whether the endpoint is usable. Credentials, query
strings, fragments, local file endpoints, and executable content are
forbidden.

`vcs` (optional, advisory)
: A lowercase identifier such as `git`, `hg`, `svn`, or `fossil`. If omitted,
a receiver MAY infer the VCS from provider metadata, an explicit endpoint,
an existing working copy, or local policy. Unsupported identifiers MUST NOT
silently fall back to Git.

`client` (optional, advisory)
: A lowercase registered client identifier such as `smartgit`,
`github-desktop`, `gitkraken`, `tower`, `vscode`, or `vscode-copilot`.
Receivers SHOULD honor the preference subject to user and organizational
policy. It is never an executable name or process argument.

`remote-name` (optional, advisory)
: Suggested local remote alias when the selected VCS supports named remotes.
It defaults to `origin`. It does not constrain matching of an existing
working copy.

`branch`, `tag`, `commit` (optional)
: Git-compatible revision selectors retained for interoperability. At most one
may be present. VCS implementations without an equivalent concept ignore
unsupported selectors.

`path` (optional)
: A normalized repository-relative file or directory path.

`line` (optional)
: A positive 1-based line number. It requires `path`.

Core parameters are UTF-8 percent-encoded using standard URI query encoding.
Duplicate core parameters, empty core values, embedded credentials, control
characters, fragments, and URIs over 8,192 characters are invalid.

## Extension parameters

A URI may contain arbitrary non-core query parameters. This is the extension
mechanism for future standards and independent implementations.

Receivers:

- MUST ignore unknown parameters without rejecting an otherwise valid URI;
- MUST NOT forward unknown parameters to a VCS command, desktop client, shell,
  environment, filesystem operation, or network request;
- MAY expose a parameter only to a trusted registered component that explicitly
  owns and validates its semantics;
- SHOULD use namespaced identifiers such as
  `client.smartgit.view` or `example.vendor-feature`;
- MUST continue to enforce global URI and value-size limits.

Unknown parameters may be repeated. Unrecognized unnamespaced names remain
available for future standardization.

## Client selection

Recommended precedence:

1. Security and organizational restrictions.
2. The user's client-hint policy.
3. A recognized `client` preference.
4. Per-repository, host, VCS, and action routing rules.
5. The user's global default.
6. An application chooser or failure.

Client identifiers may be hyphenated, but receivers MUST NOT infer fallbacks
by splitting them. A trusted registry declares fallbacks explicitly:

```json
{
  "id": "vscode-copilot",
  "fallbacks": ["copilot", "vscode"]
}
```

If the preferred client is absent, the receiver follows user policy: use a
registered fallback/default, ask, or cancel. With no `client` parameter, the
receiver SHOULD use the local default without prompting merely because the
hint is absent.

## Transport resolution

For a transport-neutral locator, receivers SHOULD:

1. Match existing working copies by normalized repository identity.
2. Use an explicit `remote` endpoint when supplied and supported.
3. Apply the user's saved host and VCS transport rules.
4. Ask a trusted provider or VCS adapter for valid connection endpoints.
5. Ask the user when safe resolution remains ambiguous.

Receivers SHOULD NOT blindly probe protocols. SSH usernames, ports, paths,
host-key prompts, and authentication behavior differ between servers. Known
provider adapters may safely offer configured alternatives such as SSH and
HTTPS in the user's preferred order.

## Examples

```text
repo://github.com/acme/project.git
repo://github.com/acme/project.git?vcs=git&client=smartgit
repo://github.com/acme/project.git?client=vscode-copilot
repo://hg.example.com/acme/project?vcs=hg
repo://example.com/team/project?vcs=svn&remote=svn%2Bssh%3A%2F%2Fexample.com%2Fteam%2Fproject
repo:open?remote=git%40bitbucket.org%3Ateam%2Fproject.git&remote-name=bitbucket
repo:open?remote=https%3A%2F%2Fexample.com%2Fteam%2Fproject.git&branch=main
```
