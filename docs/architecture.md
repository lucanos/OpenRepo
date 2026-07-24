# Architecture

```text
GitHub / Bitbucket page
        │ provider adapter extracts canonical remote
        ▼
WebExtension content script
        │ repo://host/path?vcs=git
        ▼
Operating-system URI registration
        │
        ▼
Tauri deep-link receiver
        │ parse + validate (@openrepo/protocol)
        │ select VCS, transport, and client
        │ normalize + match (@openrepo/core)
        ▼
Repository choice ─── no match ───► confirmation-first clone flow
        │
        ▼
SmartGit adapter (@openrepo/integrations)
        │ fixed executable + local path argument
        ▼
SmartGit
```

The TypeScript packages define portable behavior and are independently tested.
The Rust host owns privileged operations: filesystem scanning, reading Git
configuration, cloning, process launch, and protocol registration. The UI
receives structured values rather than command strings.

Transport-neutral locators are resolved through VCS and host adapters. The
first adapter recognizes GitHub, Bitbucket, and GitLab SSH conventions and
otherwise offers HTTPS without inventing generic SSH usernames or ports.
Client identifiers resolve through explicit registry metadata; compound slugs
are never split to guess fallbacks.

## Repository discovery

Users configure explicit search roots. The scanner performs a bounded walk,
recognizes `.git` directories and worktree `.git` files, and asks Git for
configured remotes. The in-memory index is rebuilt on demand in the first
slice. Persistent incremental indexing is deferred.

## Clone flow

When matching yields no clone, the desktop UI derives a repository folder name,
suggests a destination beneath a configured root, and uses `remote-name` or
`origin`. The user must confirm. The Rust command then invokes:

```text
git clone --origin <validated-name> -- <remote> <destination>
```

On success, SmartGit is launched with the new working-copy path.

OpenRepo does not perform an anonymous reachability check before offering or
starting a clone. A repository may be private, may require an enterprise
identity, or may use credentials known to Git but not to OpenRepo. The selected
endpoint is passed directly to Git after confirmation, allowing the user's
normal credential helper, SSH agent, and interactive authentication flow to
decide whether access is available.
