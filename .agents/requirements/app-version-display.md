# App version display

Decision: display the app version in Settings, and add a
version element by default in the status bar for the VS Code profile and
the title bar for the Dockflow profile; other profiles skip it.

## Contract

- **Single source:** `APP_VERSION` in `packages/client/src/lib/help/app-version.ts`,
  commit-count versioned (`0.1.<total commits>`, never resets;
  `.agents/requirements/commit-count-versioning.md`). About, diagnostics, Settings
  and the shell element read that constant; server client identities
  (ACP, LSP, MCP) derive the same count live.
- **Shell element:** `app-version` in the shell element registry
  (`packages/client/src/lib/shell-layout.ts`), placeable in titlebar / statusbar / sidebar,
  movable and removable in shell layout edit mode like every element. No
  profile special-case code: placement is layer/default data only.
- **Default placement (data only):**
  - Dockflow: title bar. The Dockflow profile layout ships an explicit
    shell layout mirroring the default shell with the title bar visible
    and `app-version` in it; `defaultShellLayout()` (custom stack / layout
    reset) also places it in the title bar.
  - VS Code: status bar (profile layout data, right side before panel
    status).
  - Claude / ChatGPT / macOS / Windows: not placed; users can add it in
    shell layout edit mode.
- **Format setting:** `general.appVersionFormat`
  (`name-version` default | `version` | `plain` | `hidden`), theme-managed
  so profile layers can set it, owned by the element's Configure… keys.
  Pure resolver `packages/client/src/lib/help/format-app-version.ts` (junk → default).
  `hidden` renders nothing, for users who keep the element placed but
  invisible; removing the element in edit mode also works.
- **Settings:** the Settings panel header line shows
  `Dockflow version <APP_VERSION>` next to the profile-scope note
  (EN/CS/SK `settingsAppVersion`), always visible regardless of section.
  Clicking the shell element opens Settings.
- **i18n:** new strings land EN/CS/SK together.

## Verification

- Unit: format resolver, default layout placement, VS Code/Dockflow
  profile placement, other profiles unplaced, settings defaults parity.
- Biome on touched files, bun-build of touched client modules.
- After merge: hard-reload; Dockflow title bar shows the version, VS Code
  profile status bar shows it, Settings header shows it, format setting
  changes it live.
