# Import / migrate (UX §1)

Contract for the welcome-surface import card
(`packages/client/src/components/ImportMigrateCard.tsx`, mounted in `EmptyWorkspace`
beside the sample-workspace card and setup checklist).

## Flows

- **VS Code settings** — a `settings.json`/`settings.jsonc` file is
  parsed as JSONC (comments and trailing commas tolerated) by
  `parseVscodeSettings` (`packages/client/src/lib/import-migrate/`). Keys with a
  Dockflow equivalent map to a settings patch; every other key is
  reported as skipped with a reason, never silently dropped.
  `workbench.colorCustomizations` converts through the existing
  `VSCODE_COLOR_MAP` into `appearance.themeVars` for the active
  light/dark mode; `workbench.colorTheme` is reported skipped (a name
  alone carries no colours — import the theme file instead).
- **VS Code theme** — a theme JSON document (`colors: {…}`) converts
  through the existing `profileFromFiles`/`vscodeThemeProfile`
  conversion into a colour-only user profile, added to
  `appearance.profileState.userProfiles` (same store the profile
  editor import writes).
- **Browser bookmarks** — a Netscape bookmark HTML export
  (Chrome/Firefox/Safari) or a Chrome `Bookmarks` JSON file parses
  (`parseBrowserBookmarks`) into `{url, title, folder}` entries;
  only `http:`/`https:` URLs import, duplicates within the file
  collapse, folder paths join with `/`. Apply writes through the
  existing `browser.bookmarks.add` mutation (server dedupes by URL);
  bookmarks require a signed-in account, preview does not.

## Preview + undo (both flows)

Nothing applies on file pick. The card shows a preview first:
mapped settings as `key: current → imported` plus the skipped list,
or bookmark counts (new vs already present, checked against
`browser.bookmarks.list` when signed in) with a sample. Apply is an
explicit button. After applying, Undo restores the exact prior
settings values (including unset), removes an imported theme profile
(restoring any profile it replaced), or deletes exactly the bookmark
rows the import created (pre-existing rows are never touched).
