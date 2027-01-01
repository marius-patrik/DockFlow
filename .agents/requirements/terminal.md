---
title: Terminal requirements
status: implemented
updated: 2026-12-29
# req:terminal-0001
---

# Terminal <!-- req:terminal-0002 -->

Status: implemented (PRD §5.5, done). xterm.js over a server PTY is <!-- req:terminal-0003 -->
live in the client, with profiles, shell integration, command blocks
and history, and scrollback recovery.

## Purpose <!-- req:terminal-0004 -->

The `terminal` panel gives the signed-in user a real shell on the <!-- req:terminal-0005 -->
host Dockflow runs on — one PTY per tab or split — inside the same
dockable workspace as every other app, starting in the active repo.

## Behaviour and interfaces <!-- req:terminal-0006 -->

- Each terminal tab or split owns one server PTY over WebSocket <!-- req:terminal-0007 -->
  (`/api/terminal`); extra terminal sessions are dynamic tabs, and the
  profile a session was opened with persists in its layout params.
- The active repo (repo selector) is the default working directory for <!-- req:terminal-0008 -->
  new sessions. Profiles from `terminal.profiles` define argv and
  environment additions; shell integration injects OSC 633 prompt
  hooks, feeding command blocks, command history, and cwd tracking in
  the tab title.
- Links in output are detected and open in Dockflow's Browser tab; <!-- req:terminal-0009 -->
  copy-on-selection, bell announcement, screen-reader mode, cursor
  style/blink, font, renderer, and scrollback size follow settings.
  Tools register through the global toolbar, omnibar, context menus,
  and rebindable keybindings; EN/CS/SK throughout.

## API, data and persistence <!-- req:terminal-0010 -->

- The WebSocket endpoint is session-gated like every surface (PRD §7); <!-- req:terminal-0011 -->
  resize, input, and output frames are the wire contract between
  `plugins/terminal/components/TerminalPanel.tsx` and the server PTY in
  `packages/server/src/index.ts` (shell and cwd resolution in
  `packages/server/src/resolve-terminal-shell.ts` and
  `packages/server/src/resolve-terminal-cwd.ts`, profile argv and environment
  validated server-side).
- Terminal state is session state: the PTY lives while its socket <!-- req:terminal-0012 -->
  lives. Command history and scrollback persist in localStorage per
  account for recovery across reloads; quota or private-mode failure
  degrades to no persistence, stated in code. Layout params (profile)
  persist with the layout in localStorage and Postgres per account.

## Configuration <!-- req:terminal-0013 -->

`terminal.*` settings (`settings.yaml`): `terminal.shell`, <!-- req:terminal-0014 -->
`terminal.profiles` and `terminal.defaultProfile`,
`terminal.shellIntegration`, `terminal.commandBlocks`,
`terminal.commandHistory`, `terminal.copyOnSelection`,
`terminal.cursorBlink` and `terminal.cursorStyle`,
`terminal.fontFamily` and `terminal.fontSize`,
`terminal.backgroundColor` and `terminal.foregroundColor` (empty
follows the app theme; the editor has the matching `editor.*Color`
settings), `terminal.renderer`,
`terminal.scrollback`, `terminal.screenReaderMode`,
`terminal.bellAnnounce`, and `terminal.tabTitle`. The xterm theme
follows the shell theme variables.

## Invariants and security <!-- req:terminal-0015 -->

- A terminal is code execution as the host user, so the socket <!-- req:terminal-0016 -->
  requires a valid session; there is no anonymous or shared PTY.
- The PTY environment is an allowlist (`packages/server/src/terminal-env.ts`), <!-- req:terminal-0017 -->
  never the server's own environment, so server secrets stay out of
  the shell. Profile argv and environment additions are validated
  before spawn. The allowlist is the one canonical definition for
  every host-user subprocess (terminal, LSP, agent terminals derive
  from it) and is platform-complete: on Windows it passes PATHEXT,
  SystemRoot/windir, ComSpec, USERPROFILE, APPDATA/LOCALAPPDATA,
  Program Files, TEMP/TMP and PSModulePath, because without PATHEXT
  PowerShell cannot resolve .exe/.cmd/.bat and installed apps are
  "not found" despite a complete PATH. Windows PATH is refreshed
  from the registry (Machine then User) at spawn, so an app installed
  after the server started appears without a server restart, matching
  a new system terminal; registry failure falls back to the server
  process PATH.
- Agent filesystem and terminal access stay confined to the project <!-- req:terminal-0018 -->
  root with the same environment allowlist (PRD §8); the human
  terminal is the user's own shell on their own host.

## Verification <!-- req:terminal-0019 -->

Live verification is the signed-in client: open a terminal, run <!-- req:terminal-0020 -->
commands in the active repo, split, resize, and reload with scrollback
recovery and a clean console. `bun run verify` gates unit tests
(profile parsing, link ranges, shell-integration state), format, and
UI screenshots; the client smoke covers panel rendering.

## Links <!-- req:terminal-0021 -->

- Product: [PRD §5.5](../PRD.md), [PRD §7–§8](../PRD.md) (auth, <!-- req:terminal-0022 -->
  security)
- Decisions: [ADR-0007 contribution systems](../decisions/0007-hook-contribution-systems.md), <!-- req:terminal-0023 -->
  [ADR-0017 server processing](../decisions/0017-server-processing-client-frontend.md),
  [ADR-0026 global toolbar](../decisions/0026-global-toolbar-focused-target.md)
- Contracts: [vscode.md §31.6](vscode.md#316-terminal-profiles-and-shell-integration), <!-- req:terminal-0024 -->
  [repo-selector](../requirements/repo-selector.md) (new-terminal
  working directory), [ssh-hosts](../plans/ssh-hosts.md)
  (remote hosts)
- Sibling contracts: [shell.md](shell.md), [problems.md](problems.md), <!-- req:terminal-0025 -->
  [remote.md](remote.md)
