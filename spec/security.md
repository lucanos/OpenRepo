# Security requirements

`repo:` links cross a browser-to-desktop trust boundary. Receivers must assume
an attacker controls every byte of the URI.

- Limit the full URI to 8,192 characters and individual values to 2,048.
- Permit only known actions and parameters.
- Permit only HTTPS, SSH, Git, and validated SCP-like Git remotes.
- Reject remote URLs containing credentials, control characters, backslashes,
  query strings, or fragments.
- Reject absolute, empty, traversal, and NUL-containing repository paths.
- Require one revision selector at most.
- Validate `remote-name` with Git's conservative ref-name character subset.
- Never send unknown fields to Git or an application.
- Never invoke a shell. Use executable plus argument arrays.
- Require explicit confirmation and a visible destination before cloning.
- Do not overwrite a destination or existing remote.
- Warn before first contact with an untrusted host.
- Resolve file targets and prove they remain inside the selected working copy.
- Treat repository contents and Git configuration as untrusted.

The extension extracts only provider-owned clone metadata and constructs a new
URI. It never copies arbitrary page query parameters into the desktop link.
