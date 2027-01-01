# App version display <!-- req:app-version-display-0001 -->

Preserved contract detail (former plan: app-version-display.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:app-version-display-0002 -->

Decision: display the app version in Settings, and add a <!-- req:app-version-display-0003 -->
version element by default in the status bar for the VS Code profile and
the title bar for the Dockflow profile; other profiles skip it.

## Contract <!-- req:app-version-display-0004 -->

- **Single source:** `APP_VERSION` in `packages/client/src/lib/help/app-version.ts`, <!-- req:app-version-display-0005 -->
  commit-count versioned (`0.1.<total commits>`, never resets;
  `.agents/requirements/commit-count-versioning.md`). About, diagnostics, Settings
  and the shell element read that constant; server client identities
  (ACP, LSP, MCP) derive the same count live.
- **Shell element:** `app-version` in the shell element registry <!-- req:app-version-display-0006 -->
  (`packages/client/src/lib/shell-layout.ts`), placeable in titlebar / statusbar / sidebar,
  movable and removable in shell layout edit mode like every element. No
  profile special-case code: placement is layer/default data only.
- **Default placement (data only):** <!-- req:app-version-display-0007 -->
  - Dockflow: title bar. The Dockflow profile layout ships an explicit <!-- req:app-version-display-0008 -->
    shell layout mirroring the default shell with the title bar visible
    and `app-version` in it; `defaultShellLayout()` (custom stack / layout
    reset) also places it in the title bar.
  - VS Code: status bar (profile layout data, right side before panel <!-- req:app-version-display-0009 -->
    status).
  - Claude / ChatGPT / macOS / Windows: not placed; users can add it in <!-- req:app-version-display-0010 -->
    shell layout edit mode.
- **Format setting:** `general.appVersionFormat` <!-- req:app-version-display-0011 -->
  (`name-version` default | `version` | `plain` | `hidden`), theme-managed
  so profile layers can set it, owned by the element's Configure… keys.
  Pure resolver `packages/client/src/lib/help/format-app-version.ts` (junk → default).
  `hidden` renders nothing, for users who keep the element placed but
  invisible; removing the element in edit mode also works.
- **Settings:** the Settings panel header line shows <!-- req:app-version-display-0012 -->
  `Dockflow version <APP_VERSION>` next to the profile-scope note
  (EN/CS/SK `settingsAppVersion`), always visible regardless of section.
  Clicking the shell element opens Settings.
- **i18n:** new strings land EN/CS/SK together. <!-- req:app-version-display-0013 -->

## Verification <!-- req:app-version-display-0014 -->

- Unit: format resolver, default layout placement, VS Code/Dockflow <!-- req:app-version-display-0015 -->
  profile placement, other profiles unplaced, settings defaults parity.
- Biome on touched files, bun-build of touched client modules. <!-- req:app-version-display-0016 -->
- After merge: hard-reload; Dockflow title bar shows the version, VS Code <!-- req:app-version-display-0017 -->
  profile status bar shows it, Settings header shows it, format setting
  changes it live.
