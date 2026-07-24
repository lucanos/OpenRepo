# OpenRepo

OpenRepo is the reference desktop broker for the vendor-neutral `repo:` URI
scheme. It lets a repository webpage describe what should be opened while the
user decides which local application handles it.

The first vertical slice supports:

- `repo:?remote=…` and `repo:open?remote=…`
- GitHub and Bitbucket Cloud repository pages
- matching existing clones across HTTPS, SSH, SCP-like, and `git://` remotes
- opening a matching clone in SmartGit
- a confirmation-first clone flow with `remote-name` defaulting to `origin`

## Repository layout

```text
apps/desktop          Tauri 2 desktop handler and clone/open UI
apps/extension        WebExtension content script for GitHub and Bitbucket
packages/protocol     repo: URI parser, validator, and serializer
packages/core         remote normalization and repository matching
packages/integrations data-driven desktop integrations (SmartGit first)
spec                   implementation-neutral URI specification
docs                   architecture, security, and decisions
```

## Development

Requirements:

- Node.js 20 or newer
- Rust 1.77.2 or newer
- Tauri's platform prerequisites

```sh
npm install
npm run check
npm run dev:extension
npm run dev:desktop
```

Load `apps/extension/dist` as an unpacked extension after building. Install the
desktop app before testing browser launches so the operating system has a
registered `repo:` handler.

## Status

This is an early reference implementation. URI inputs are untrusted, cloning
requires confirmation, and only SmartGit is supported as a desktop target.

## License

MIT
