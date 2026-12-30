# Layout edit mode: everything editable

Status: implemented — sidebar always editable, drag everything
(including the tab bar and placeable chevrons), tab-bar inspector and
generated settings/theme forms are live in `ShellEditPanel` /
`ShellLayout`, with the edit-mode guarantee, tab-bar drag and
generated-form coverage unit-tested in `layout-edit-forms.test.ts`.

Decision: sidebar disappeared in layout configuration mode so it
could not be edited, and it was ugly before; tab bar plus literally
everything the schema allows must be editable interactively in layout
mode, with settings as generated forms.

## Root causes found

- `RegionVisibility` in `ShellEditPanel` filtered the sidebar out, so a
  hidden sidebar could never be unhidden from the editor.
- Zen mode removed the sidebar (and bars) from the tree even in edit
  mode; a collapsed sidebar rendered as an icon rail of truncated
  labels, effectively uneditable.
- The tab bar is Dockview chrome, not a shell region, so it had no
  selection target or inspector at all.
- Element settings forms handled only some field types; multiselect and
  textarea fell through to a text input. Only settings an element
  explicitly listed were reachable.

## Contract

- Edit mode is a guarantee: every region (titlebar, sidebar, status
  bar) renders expanded and selectable regardless of zen mode, hidden
  regions, or collapsed state. Hidden/collapsed state is shown as a
  badge, never by removing the surface. Exiting edit mode restores the
  exact prior visibility (edit mode changes no persisted visibility by
  itself).
- The editor panel lists every region with its placed elements; clicking
  a row selects that element even if it is offscreen, collapsed, or in
  a hidden region. Region visibility toggles cover all regions,
  sidebar included.
- Clicking the tab bar in edit mode selects the tab bar; its inspector
  is generated from the settings schema (every tab-related field) plus
  every theme variable in the Tabs group and tab geometry lengths.
  Tab selection is word-based over key/variable names (camelCase humps
  and separators), so `editor.previewTabs` is in and table/tablet
  names are out.
- Settings tab: a generated form for every field in `settings.json`
  (369 fields, 14 sections), searchable by label/key/description,
  grouped by section, every field type rendered (boolean, select,
  multiselect, number, slider, color, text, textarea), with per-field
  reset to the schema default. New schema fields appear automatically.
- Theme tab: a generated form for every registered theme variable
  (`THEME_VARIABLES`), grouped and searchable, editing the current
  mode's overrides in `appearance.themeVars` exactly like ThemeEditor.
- Element inspector style schema is descriptor-driven (background,
  padding, radius, opacity, margin, border width/colour, font size,
  font weight, gap) so new style properties are one descriptor entry.
- No profile special cases; all of the above is general mechanism.
  Persistence is the existing settings record (localStorage + account).

## Verification

- Unit tests for the generated-form descriptors (tab field selection,
  search filtering, style descriptors).
- Headless: enter edit mode with sidebar hidden + collapsed + zen,
  assert sidebar region and tab bar are present/selectable, screenshot.
