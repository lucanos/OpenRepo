# ADR 0003: Hierarchical locators, VCS neutrality, and client hints

Status: accepted

Use `repo://authority/path` as the preferred transport-neutral representation
of a repository for the default `open` action. Retain
`repo:open?remote=…` and `repo:?remote=…` as explicit endpoint forms.

The earlier rejection of `repo://open` remains correct because `open` would be
misinterpreted as an authority. In the new locator form that parsing behavior
is intentional: the authority is the repository server and the path is its
repository identity.

The protocol is VCS-neutral. `vcs` and `client` are advisory identifiers.
Unknown parameters are valid extension data but inert unless a trusted
registered component owns them. No parameter is forwarded generically to a
process or application.

Hyphenated client slugs are permitted. Fallbacks are explicit registry
metadata, not substrings inferred from a slug.
