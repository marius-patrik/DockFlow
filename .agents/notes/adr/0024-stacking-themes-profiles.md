# ADR-0024: Stacking themes and profile folders

- Status: Accepted 2026-12-27
- Context: Patrik wants ultracustomizable theming: multiple maintained
  themes that stack, separate layout/colour/UI-icon/file-icon themes,
  built-in VS Code / Claude / ChatGPT / Dockflow / macOS / Windows
  profiles, full icon management, and profiles as folders of JSONs.

## Decision

- A **profile is a folder of JSON documents**: `profile.json` manifest
  (id, label, description, stack order) plus `layout.json`, `color.json`,
  `ui-icons.json`, `file-icons.json`. Each layer doc is
  `{kind, label, settings}` where settings is a flat settings patch.
  Built-ins ship as folders in repo `.data/resourcepacks/<id>/`; user profiles use
  the identical shape in the settings record (localStorage + Postgres
  per account) and mirror to `.data/user-profiles/<userId>/<id>/` via the
  `profiles` tRPC router. Import/export is folder or zip (minimal
  in-repo ZIP codec, no dependency); VS Code colour-theme JSON imports
  as a colour-only profile.
- **Resolution**: schema defaults → ordered theme stack layers (later
  overrides earlier per key; `appearance.themeVars` merges per mode per
  variable; icon mappings merge per entry) → user overrides. User
  tweaks are the diff between stored values and the last resolved stack
  snapshot (`base`), and built-ins are never mutated.
- **Settings are per profile** (Patrik 2026-12-27,
  `.agents/notes/plans/settings-per-profile.md`): the profile state carries a
  settings snapshot per profile bucket inside the same settings record
  (localStorage + Postgres); a switch captures the outgoing profile's
  live values and restores the incoming profile's, first visit inherits
  non-theme-managed account preferences only, and legacy global records
  migrate into the active bucket on load. Only `THEME_MANAGED_KEYS` may be set by a layer;
  anything else in an imported profile is dropped.
- **Icon themes** are settings layers too: UI pack (lucide-animated /
  lucide static), file pack (Simple Icons brand / lucide generic),
  separate colour modes (inherit/brand/monochrome/tint) + tints, size,
  stroke, per-panel and per-file-type/extension/filename mapping
  overrides with per-mapping colour, and custom uploaded SVGs
  (sanitized, stored per account). No new icon dependencies; a real
  VS Code/Seti/material icon pack would be a future dependency decision.
- macOS/Windows profiles include a `window-controls` shell element
  (traffic lights / Win11 buttons, wired to close/collapse/maximize),
  vibrancy/mica-ish translucent shell surfaces, SF/Segoe font stacks,
  and a taskbar-like status bar for Windows.

- **Inheritance + keybindings layer** (2026-12-27,
  `.agents/notes/plans/styling-profile-inheritance.md`): a manifest may
  `extends` another profile — activation stacks the parent chain's
  layers first, the child overrides per key, cycles/missing parents
  stop the walk. `keybindings.json` is a sixth layer kind setting
  `keybindings.overrides` (theme-managed, merged and user-diffed per
  command), so a profile ships its own shortcuts as folder data.

## Consequences

- `applySettings` resolves the stack on every apply; the Settings
  "Profiles & themes" view edits profile/stack/icons, and profile
  switching is also in the command palette and account menu.
- Existing theme presets/theme editor keep working: they write user
  overrides on top of the stack.
- Server restart is required for the new `profiles` router; until then
  user profiles still persist via the settings record, folder mirroring
  just fails soft with a toast.

## Amendment (2026-12-29)

User-visible surfaces are Appearance (profile/theme editing) and Preferences; schema is `settings.yaml`.
