# ADR-0001: Tauri for desktop, never Electron

- Status: Accepted 2026-12-27
- Date: 2026-12-27 (backfilled from AGENTS.md/README/git history)

## Context

Dockflow is a desktop-style web app; the maintainer wants a desktop build. Electron was considered again during the Browser-tab design (it would give a real Chromium webview).

## Decision

Desktop build uses Tauri (`apps/native/`, scaffold only; builds on a configured Mac — no Rust toolchain on the VM). Electron is rejected outright: 'not electron we are using tauri for the desktop build'. Browser-tab limitations are solved in the web architecture instead (ADR-0014).

## Consequences

Small native shell, system webview quirks to live with; no bundled Chromium, so no CEF-style browser embedding. Tauri build is untested until run on the Mac.

## Amendment (2026-12-29)

Tauri remains the desktop build; unsigned releases are fine. The scaffold-only/untested consequence above is historical.
