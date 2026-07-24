# Security requirements

`repo:` links cross a browser-to-desktop trust boundary. Receivers must assume
an attacker controls every byte of the URI.

- Limit the full URI to 8,192 characters and individual values to 2,048.
- Permit only known actions and validate every standardized parameter.
- Treat transport endpoints as VCS-adapter input; reject local, executable,
  credential-bearing, query-bearing, and fragment-bearing endpoint forms.
- Reject remote URLs containing credentials, control characters, backslashes,
  query strings, or fragments.
- Reject absolute, empty, traversal, and NUL-containing repository paths.
- Require one revision selector at most.
- Validate `remote-name` with Git's conservative ref-name character subset.
- Ignore unknown parameters by default. Never send them to a VCS, application,
  shell, environment, filesystem operation, or network request.
- Expose an extension parameter only to a trusted registered component that
  explicitly owns and validates it.
- Resolve client IDs only through a trusted registry. Never interpret a client
  ID as an executable path or infer fallbacks by splitting its slug.
- Never invoke a shell. Use executable plus argument arrays.
- Require explicit confirmation and a visible destination before cloning.
- Do not preflight repository reachability or reject a repository because an
  anonymous request cannot see it. Authentication belongs to the VCS client
  and the user's configured credential providers.
- Do not overwrite a destination or existing remote.
- Warn before first contact with an untrusted host.
- Resolve file targets and prove they remain inside the selected working copy.
- Treat repository contents and Git configuration as untrusted.

The extension extracts only provider-owned repository identity and constructs
a new URI. It never copies arbitrary page query parameters into the desktop
link.
