# ADR 0001: Tauri desktop and portable WebExtension

Status: accepted

Use Tauri 2 for the desktop broker and a framework-light TypeScript
WebExtension for browser injection.

Tauri keeps the continuously resident application small and gives privileged
operations a Rust boundary. A manifest-v3-compatible extension works in Chrome
and Edge now and keeps the content script portable to Firefox. The tradeoff is
that contributors need the Rust and native platform toolchains.
