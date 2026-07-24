# Repository URI Scheme (`repo:`) — draft 0.1

## Status

This document defines an implementation-neutral URI scheme. OpenRepo is a
reference implementation; no application has exclusive handling rights.

## Syntax

The scheme uses an opaque URI shape:

```text
repo:[action]?[parameters]
```

The canonical action is `open`. An omitted action defaults to `open`, so these
are synonymous:

```text
repo:?remote=https%3A%2F%2Fexample.com%2Fteam%2Fproject.git
repo:open?remote=https%3A%2F%2Fexample.com%2Fteam%2Fproject.git
```

Generators SHOULD emit the explicit `repo:open` form. Receivers MUST accept
both forms. The hierarchical forms `repo://open` and `repo://` are not part of
this draft because standard parsers interpret `open` as an authority.

## Actions

`open`
: Locate an existing local clone and open it. If none exists, a receiver MAY
offer a user-confirmed clone flow.

All other actions are reserved until specified. Receivers MUST reject unknown
actions rather than reinterpret them.

## Parameters

`remote` (required)
: A clone-capable Git remote using `https`, `ssh`, or `git`, or an SCP-like SSH
form such as `git@example.com:team/project.git`.

`remote-name` (optional, advisory)
: Suggested local Git remote name when cloning or adding a remote. Defaults to
`origin`. It does not constrain matching of an existing clone.

`branch`, `tag`, `commit` (optional)
: Revision selectors. At most one may be present. The initial implementation
preserves these as intent but does not automatically check out revisions.

`path` (optional)
: A repository-relative file or directory. It must not be absolute or escape
the repository.

`line` (optional)
: A positive 1-based line number. It requires `path`.

Parameters are UTF-8 percent-encoded using standard URI query encoding.
Duplicate core parameters, empty values, embedded credentials, control
characters, fragments, and URIs over 8,192 characters are invalid.

Unknown parameters MUST be ignored and MUST NOT be forwarded to child
processes.

## Processing

1. Parse and validate the URI as untrusted input.
2. Normalize the remote to a transport-neutral repository identity.
3. Find local repositories with a matching normalized remote.
4. If exactly one exists, ask the configured integration to open it.
5. If several exist, require the user to choose.
6. If none exist, optionally offer a confirmation-first clone flow.

## Examples

```text
repo:open?remote=https%3A%2F%2Fgithub.com%2Fopenrepo%2Fopenrepo.git
repo:?remote=git%40bitbucket.org%3Ateam%2Fproject.git&remote-name=bitbucket
repo:open?remote=https%3A%2F%2Fexample.com%2Fteam%2Fproject.git&branch=main
repo:open?remote=https%3A%2F%2Fexample.com%2Fteam%2Fproject.git&commit=abc123&path=src%2Findex.ts&line=42
```
