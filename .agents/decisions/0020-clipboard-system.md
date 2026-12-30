# ADR-0020: Unified clipboard system + history manager

- Status: Accepted 2026-12-27
- Date: 2026-12-27 (backfilled from AGENTS.md/README/git history)

## Context

Right-click menus lacked clipboard functions; ad-hoc `navigator.clipboard` calls were scattered, with no history and no sensitive-data rules.

## Decision

One API `packages/client/src/lib/clipboard.ts` (text/rich/image, execCommand fallback for non-secure contexts, permission-denied toasts); context-menu clipboard section everywhere with per-surface providers (Monaco, xterm, DB grid, file tree, browser iframe bridge); history localStorage + Postgres (`clipboard_items`), manager dialog + shell element + `mod+shift+v`, pin/search/delete; sensitive copies (keychain, password fields, `[data-clipboard-sensitive]`) never enter history.

## Consequences

Consistent clipboard behaviour + history; browser-iframe clipboard remains limited by the proxy. History is a privacy surface — settings for size/persist/clear exist.
