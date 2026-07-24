# Unknowns discovered during the first slice

1. Tauri deep-link delivery differs by platform. Windows and Linux launch a
   second process unless the single-instance plugin forwards the URI; macOS
   relies on bundle-time registration. The app therefore needs both plugins.
2. GitHub exposes an HTTPS clone URL reliably in page metadata, while
   Bitbucket's DOM and clone controls are more changeable. Provider extraction
   needs fixtures and monitoring rather than assuming stable CSS selectors.
3. `repo:` is short and unregistered. Before public standardization, the
   project must perform a fresh collision/trademark/ecosystem survey and pursue
   provisional IANA registration.
4. Launching SmartGit with a path is platform-specific and installation paths
   vary. Detection needs user override and field testing on Windows and macOS.
5. A clone URL alone cannot safely communicate authentication. OpenRepo relies
   on the user's existing Git credential and SSH setup and never places secrets
   in a `repo:` link.
6. Revision intent is underspecified when the matching clone has local changes.
   The first slice carries selectors through validation but deliberately does
   not check out or mutate a working copy.
7. Multiple clones of one remote require a chooser and remembered preference;
   silently choosing the first match is unsafe.
