# VS Code terminal profiles & shell integration (slice 9 remainder) <!-- req:vscode-terminal-profiles-0001 -->

Preserved contract detail (former plan: vscode-terminal-profiles.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:vscode-terminal-profiles-0002 -->

Contract for the terminal batch of §28 settings keys. Every key is a <!-- req:vscode-terminal-profiles-0003 -->
general Dockflow customisation: schema field in `settings.json` (stock
default = current behaviour), theme-managed so any profile ships its
value as layout-layer data, a real consumer, and unit-tested pure
engines. No profile branches, no new dependencies.

## Keys in this batch <!-- req:vscode-terminal-profiles-0004 -->

<!-- req:vscode-terminal-profiles-0005 -->

| VS Code key | Dockflow key | Default (stock) | VS Code profile | Consumer |
| --- | --- | --- | --- | --- |
| `terminal.integrated.profiles.linux` | `terminal.profiles` | `""` | — (user data) | Terminal panel profile resolution + panel-menu launcher | <!-- req:vscode-terminal-profiles-0020 -->
| `terminal.integrated.defaultProfile.linux` | `terminal.defaultProfile` | `""` | — (user data) | Terminal panel: named profile wins over `terminal.shell` | <!-- req:vscode-terminal-profiles-0021 -->
| `terminal.integrated.shellIntegration.enabled` | `terminal.shellIntegration` | `false` | `true` | Server prompt-hook injection (bash/zsh/fish) + client OSC 633/7 parsing with cwd/exit readout | <!-- req:vscode-terminal-profiles-0022 -->

## Profile format <!-- req:vscode-terminal-profiles-0006 -->

Dockflow text form (settings fields are scalars, like `files.exclude` <!-- req:vscode-terminal-profiles-0007 -->
and `files.associations`): semicolon-separated `name=path [args...]`
entries, e.g. `bash=/bin/bash; zsh login=/bin/zsh -l`. Args split on
whitespace; single/double quotes group one arg. Junk entries (no `=`,
empty name/path, duplicate name — first wins) are dropped by the pure
parser, never thrown. Caps: 32 profiles, 16 args, 256 chars per arg.

Resolution precedence for a new local terminal: explicit panel-menu <!-- req:vscode-terminal-profiles-0008 -->
profile pick → `terminal.defaultProfile` (when it names a defined
profile) → `terminal.shell` → server default shell. An unknown default
profile name falls through silently (the setting may name a profile
defined on another machine/profile). Profiles apply to local
terminals; an SSH-selected host keeps its remote login shell.

## Server contract <!-- req:vscode-terminal-profiles-0009 -->

The terminal WebSocket gains two optional query params beside `shell`: <!-- req:vscode-terminal-profiles-0010 -->

- `args`: JSON array of strings, validated server-side (array of <!-- req:vscode-terminal-profiles-0011 -->
  ≤16 strings, ≤256 chars each, no NUL); invalid → no args. Spawn is
  argv-only (`[shell, ...args, '-i']`), shell path keeps the existing
  `/bin|/usr/bin` allowlist, PTY env stays the allowlist.
- `shellIntegration=1`: local shells get prompt hooks emitting <!-- req:vscode-terminal-profiles-0012 -->
  OSC 633 (`D;<exit>`, `A`, `P;Cwd=<cwd>`) — bash via a generated
  `--init-file` that sources `~/.bashrc` first, zsh via a generated
  `ZDOTDIR` whose `.zshrc` sources the user's, fish via
  `--init-command`. Generated files live in a per-session temp dir,
  removed when the socket closes. Other shells get
  `DOCKFLOW_SHELL_INTEGRATION=1` in the env only. SSH sessions are not
  injected; the client still parses sequences a remote shell emits.

## Client contract <!-- req:vscode-terminal-profiles-0013 -->

When `terminal.shellIntegration` is on, the panel registers xterm OSC <!-- req:vscode-terminal-profiles-0014 -->
handlers for 633 and 7. A pure state machine
(`plugins/terminal/functions/shell-integration-state.ts`) folds events
into `{ cwd, lastExitCode, promptSeen }`: the first `D` before any
prompt is ignored (no command ran yet), `P;Cwd=` and OSC 7
(`file://host/path`, percent-decoded) set cwd. The panel shows a
small readout chip (cwd + last exit status) while integration is on
and a cwd is known. Toggling the setting or changing the resolved
profile reconnects the session, like changing `terminal.shell` today.

The panel menu gains one item per defined profile ("New terminal: <!-- req:vscode-terminal-profiles-0015 -->
<name>") plus "New terminal: Default" to clear a pick; picking
reconnects with that profile. No profiles defined → menu unchanged.

## Persistence / migration <!-- req:vscode-terminal-profiles-0016 -->

Settings persist localStorage + Postgres per account and per profile <!-- req:vscode-terminal-profiles-0017 -->
like every theme-managed key; defaults reproduce stock behaviour, so
existing accounts see no change until they define profiles, switch to
the VS Code profile (shell integration on), or edit the settings.
`settings-defaults.ts` is regenerated from `settings.json`.

## Status <!-- req:vscode-terminal-profiles-0018 -->

- 2026-12-27: implemented. Parity 155 -> 158 checked / 493 open <!-- req:vscode-terminal-profiles-0019 -->
  (3 §28 boxes flipped; §15/§20 annotated partial). Unit tests 9/9
  (`.dev/tests/unit/terminal-profiles.test.ts`); bash + zsh hooks verified
  emitting OSC 633 `D;<exit>`/`A`/`P;Cwd=` against real shells.
  Remaining slice 9: long-tail keys (debug/extensions/telemetry/
  update/trust/remote/chat, terminal tabs/env) plus the unmerged
  associations/nesting/autofetch and encoding/hotExit/watcherExclude/
  blame branches. Remaining slices: 3 (Codicon/Seti dependency pick),
  10 remainder (debug/testing/extensions), 11.
