---
title: Terminal requirements
status: implemented
updated: 2026-12-29
---

# Terminal

Status: implemented (PRD §5.5, done). xterm.js over a server PTY is
live in the client, with profiles, shell integration, command blocks
and history, and scrollback recovery.

## Purpose

The `terminal` panel gives the signed-in user a real shell on the
host Dockflow runs on — one PTY per tab or split — inside the same
dockable workspace as every other app, starting in the active repo.

## Behaviour and interfaces

- Each terminal tab or split owns one server PTY over WebSocket
  (`/api/terminal`); extra terminal sessions are dynamic tabs, and the
  profile a session was opened with persists in its layout params.
- The active repo (repo selector) is the default working directory for
  new sessions. Profiles from `terminal.profiles` define argv and
  environment additions; shell integration injects OSC 633 prompt
  hooks, feeding command blocks, command history, and cwd tracking in
  the tab title.
- Links in output are detected and open in Dockflow's Browser tab;
  copy-on-selection, bell announcement, screen-reader mode, cursor
  style/blink, font, renderer, and scrollback size follow settings.
  Tools register through the global toolbar, omnibar, context menus,
  and rebindable keybindings; EN/CS/SK throughout.

## API, data and persistence

- The WebSocket endpoint is session-gated like every surface (PRD §7);
  resize, input, and output frames are the wire contract between
  `packages/client/src/panels/TerminalPanel.tsx` and the server PTY in
  `packages/server/src/index.ts` (shell and cwd resolution in
  `packages/server/src/resolve-terminal-shell.ts` and
  `packages/server/src/resolve-terminal-cwd.ts`, profile argv and environment
  validated server-side).
- Terminal state is session state: the PTY lives while its socket
  lives. Command history and scrollback persist in localStorage per
  account for recovery across reloads; quota or private-mode failure
  degrades to no persistence, stated in code. Layout params (profile)
  persist with the layout in localStorage and Postgres per account.

## Configuration

`terminal.*` settings (`settings.yaml`): `terminal.shell`,
`terminal.profiles` and `terminal.defaultProfile`,
`terminal.shellIntegration`, `terminal.commandBlocks`,
`terminal.commandHistory`, `terminal.copyOnSelection`,
`terminal.cursorBlink` and `terminal.cursorStyle`,
`terminal.fontFamily` and `terminal.fontSize`, `terminal.renderer`,
`terminal.scrollback`, `terminal.screenReaderMode`,
`terminal.bellAnnounce`, and `terminal.tabTitle`. The xterm theme
follows the shell theme variables.

## Invariants and security

- A terminal is code execution as the host user, so the socket
  requires a valid session; there is no anonymous or shared PTY.
- The PTY environment is an allowlist (`packages/server/src/terminal-env.ts`),
  never the server's own environment, so server secrets stay out of
  the shell. Profile argv and environment additions are validated
  before spawn.
- Agent filesystem and terminal access stay confined to the project
  root with the same environment allowlist (PRD §8); the human
  terminal is the user's own shell on their own host.

## Verification

Live verification is the signed-in client: open a terminal, run
commands in the active repo, split, resize, and reload with scrollback
recovery and a clean console. `bun run verify` gates unit tests
(profile parsing, link ranges, shell-integration state), format, and
UI screenshots; the client smoke covers panel rendering.

## Links

- Product: [PRD §5.5](../PRD.md), [PRD §7–§8](../PRD.md) (auth,
  security)
- Decisions: [ADR-0007 contribution systems](../decisions/0007-hook-contribution-systems.md),
  [ADR-0017 server processing](../decisions/0017-server-processing-client-frontend.md),
  [ADR-0026 global toolbar](../decisions/0026-global-toolbar-focused-target.md)
- Contracts: [vscode.md §31.6](vscode.md#316-terminal-profiles-and-shell-integration),
  [repo-selector](../requirements/repo-selector.md) (new-terminal
  working directory), [ssh-hosts](../plans/ssh-hosts.md)
  (remote hosts)
- Sibling contracts: [shell.md](shell.md), [problems.md](problems.md),
  [remote.md](remote.md)
