# VS Code panel alignment + preferred colour themes (slice 9 long tail 8)

Contract for the next §28 settings batch. Every key is a general
Dockflow customisation with a real consumer and unit-tested pure
resolvers; no profile branches, no new dependencies. Deliberately
disjoint from the unmerged `agent/vscode-next` (associations / file
nesting / autofetch), `agent/vscode-next2` (encoding / hot exit /
watcher exclude / blame) and `agent/vscode-next5` (title bar style /
editor tabs / editor actions location / product icon theme /
walkthroughs) branches.

## Keys in this batch

| VS Code key | Dockflow key | Default (stock) | Consumer |
| --- | --- | --- | --- |
| `workbench.panel.alignment` | `workbench.panelAlignment` | `justify` | Secondary panel (bottom/top) horizontal extent: `justify` full width (stock), `center`/`left`/`right` inset to 75% aligned accordingly |
| `workbench.preferredDarkColorTheme` | `workbench.preferredDarkColorTheme` | `''` | Profile id activated when auto-detect colour scheme resolves dark |
| `workbench.preferredLightColorTheme` | `workbench.preferredLightColorTheme` | `''` | Profile id activated when auto-detect colour scheme resolves light |

## Semantics

- Panel alignment is theme-managed (profiles ship it as layout data)
  and applies only while the secondary panel sits at the bottom or
  top; left/right panel positions keep their sash width. The group
  header actions tag their edge-group element with
  `data-dockflow-edge-area` (panel vs sidebar, from the existing
  `edgeAreaOfGroup`), `applySettings` stamps
  `html[data-panel-alignment]`, and CSS insets only the tagged panel
  group. `justify` is byte-identical stock geometry.
- Preferred colour themes name a profile by id (built-in or user
  profile; empty = keep the active profile, unknown ids are
  ignored). They only act while `window.autoDetectColorScheme` is
  on: when the resolved OS scheme's preferred profile differs from
  the active profile, the shell activates it through the same
  `profileActivationPatch` path as the profile picker (lazy built-in
  chain pre-loaded, settings-per-profile buckets captured/restored).
  This is Dockflow's colour-theme equivalent: a profile carries the
  colour layer, so switching profile is switching theme.
- The preferred-theme keys and `window.autoDetectColorScheme` live
  outside every profile settings bucket (`PROFILE_META_KEYS`):
  they describe which profile to be in, so capturing them per
  bucket would lose them on the switch they trigger. `stackPatch`
  preserves meta keys across a profile switch instead of resetting
  them to schema defaults. They are therefore not theme-managed —
  a profile layer cannot set them; they are account preferences.
- Activation is guarded against re-entry and only fires on a real
  mismatch, so manually picking another profile while auto-detect
  is on is overridden only when the scheme (or the preferred value)
  next changes the target — matching VS Code, where the preferred
  theme wins while auto-detect is on. Turning auto-detect off stops
  all switching immediately.

## Pure engines

`packages/client/src/lib/workbench-options/` gains one-function-per-file resolvers:
`resolve-panel-alignment` (junk → `justify`) and
`preferred-profile-for-scheme` (scheme + preferred dark/light +
active id → profile id to activate, or null). Junk/empty/same-id
values resolve to no switch.

## Persistence / migration

Settings persist localStorage + Postgres per account like every
key; defaults reproduce stock behaviour (justify, no preferred
profile). `settings-defaults.ts` is regenerated from
`settings.json`; shell-layout `settingsKeys` declare panel
alignment on the secondary-panel-toggle and layout-controls
elements so Configure… edits it inline. Existing stored
auto-detect values keep working and now survive profile switches.

## Status

- 2026-12-27: implemented. Parity 170 -> 173 checked / 478 open
  (3 §28 boxes flipped). Unit tests 5/5 new
  (`.dev/tests/unit/panel-preferred-themes.test.ts`) + settings-defaults
  and long-tail contract suites green. Remaining slice 9:
  terminal tabs, git parent folders, debug/extensions/telemetry/
  update/trust/remote/inline-chat/simple-dialog keys (need their
  subsystems), plus merging `agent/vscode-next` /
  `agent/vscode-next2` / `agent/vscode-next5`. Remaining slices: 3
  (Codicon/Seti dependency pick), 10 remainder, 11.
