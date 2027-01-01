# Import / migrate (UX §1) <!-- req:import-migrate-0001 -->

Preserved contract detail (former plan: import-migrate.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:import-migrate-0002 -->

Contract for the welcome-surface import card <!-- req:import-migrate-0003 -->
(`packages/client/src/components/ImportMigrateCard.tsx`, mounted in `EmptyWorkspace`
beside the sample-workspace card and setup checklist).

## Flows <!-- req:import-migrate-0004 -->

- **VS Code settings** — a `settings.json`/`settings.jsonc` file is <!-- req:import-migrate-0005 -->
  parsed as JSONC (comments and trailing commas tolerated) by
  `parseVscodeSettings` (`packages/client/src/lib/import-migrate/`). Keys with a
  Dockflow equivalent map to a settings patch; every other key is
  reported as skipped with a reason, never silently dropped.
  `workbench.colorCustomizations` converts through the existing
  `VSCODE_COLOR_MAP` into `appearance.themeVars` for the active
  light/dark mode; `workbench.colorTheme` is reported skipped (a name
  alone carries no colours — import the theme file instead).
- **VS Code theme** — a theme JSON document (`colors: {…}`) converts <!-- req:import-migrate-0006 -->
  through the existing `profileFromFiles`/`vscodeThemeProfile`
  conversion into a colour-only user profile, added to
  `appearance.profileState.userProfiles` (same store the profile
  editor import writes).
- **Browser bookmarks** — a Netscape bookmark HTML export <!-- req:import-migrate-0007 -->
  (Chrome/Firefox/Safari) or a Chrome `Bookmarks` JSON file parses
  (`parseBrowserBookmarks`) into `{url, title, folder}` entries;
  only `http:`/`https:` URLs import, duplicates within the file
  collapse, folder paths join with `/`. Apply writes through the
  existing `browser.bookmarks.add` mutation (server dedupes by URL);
  bookmarks require a signed-in account, preview does not.

## Preview + undo (both flows) <!-- req:import-migrate-0008 -->

Nothing applies on file pick. The card shows a preview first: <!-- req:import-migrate-0009 -->
mapped settings as `key: current → imported` plus the skipped list,
or bookmark counts (new vs already present, checked against
`browser.bookmarks.list` when signed in) with a sample. Apply is an
explicit button. After applying, Undo restores the exact prior
settings values (including unset), removes an imported theme profile
(restoring any profile it replaced), or deletes exactly the bookmark
rows the import created (pre-existing rows are never touched).
