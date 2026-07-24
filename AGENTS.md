# OpenRepo agent guide

## Scope

OpenRepo is both a reference implementation and a steward of an
implementation-neutral URI specification. Do not couple the `repo:` scheme to
OpenRepo, SmartGit, a particular Git host, or a particular operating system.

## Invariants

- Treat every URI, webpage value, Git config value, and filesystem path as
  untrusted input.
- Never add arbitrary command-line arguments or shell command templates.
- Spawn executables with argument arrays; never interpolate through a shell.
- Never clone or add a remote without an explicit user confirmation.
- Keep repository identity matching transport-neutral.
- Keep the scheme VCS-neutral; Git is the first adapter, not the protocol.
- `repo://host/path` is the preferred locator for the default `open` action.
- `repo:?remote=…` and `repo:open?remote=…` remain synonymous endpoint forms.
- `remote-name` is advisory and defaults to `origin`.
- `client` and `vcs` are advisory identifiers, never executable input.
- Unknown parameters are inert unless a trusted registered component explicitly
  owns and validates them. Never forward them generically.
- Client fallback chains are explicit registry metadata. Never split slugs.
- Reject ambiguous revision selectors (`branch`, `tag`, or `commit` together).
- Repository-relative `path` values must not escape the repository.

## Working agreement

- Add tests when changing protocol parsing or remote normalization.
- Keep provider page scraping isolated behind provider adapters.
- Document protocol changes in `spec/repo-uri.md` before implementation.
- Record consequential architectural decisions in `docs/decisions/`.
- Run `npm run check` before submitting a change.
- Rust changes should also pass `cargo fmt --check`, `cargo clippy`, and
  `cargo test` from `apps/desktop/src-tauri`.
