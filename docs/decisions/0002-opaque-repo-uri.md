# ADR 0002: Opaque `repo:` URI with default open action

Status: superseded by ADR 0003

Use `repo:open?remote=…` as the canonical spelling and accept
`repo:?remote=…` as shorthand. Do not use `repo://open`: generic URI parsers
interpret `open` as an authority rather than an action.

The scheme expresses repository intent rather than a receiving application.
`git:` remains a transport scheme and is accepted only inside `remote`.
