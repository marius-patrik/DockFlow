# Layout edit mode: everything editable <!-- req:layout-edit-everything-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:layout-edit-everything-0002 -->
parity state and open clauses live in the owning requirements
checklist ([layout.md](layout.md), [shell.md](shell.md)). The
sidebar is always editable, everything drags (including the tab bar
and placeable chevrons), and the tab-bar inspector and generated
settings/theme forms are live in `ShellEditPanel` / `ShellLayout`,
with the edit-mode guarantee, tab-bar drag and generated-form
coverage unit-tested in `layout-edit-forms.test.ts`. Everything the
schema allows is editable interactively in layout mode, with
settings as generated forms and no profile special cases.

## Contract <!-- req:layout-edit-everything-0003 -->

- Edit mode is a guarantee: every region (titlebar, sidebar, status <!-- req:layout-edit-everything-0004 -->
  bar) renders expanded and selectable regardless of zen mode, hidden
  regions, or collapsed state. Hidden/collapsed state is shown as a
  badge, never by removing the surface. Exiting edit mode restores the
  exact prior visibility (edit mode changes no persisted visibility by
  itself).
- The editor panel lists every region with its placed elements; clicking <!-- req:layout-edit-everything-0005 -->
  a row selects that element even if it is offscreen, collapsed, or in
  a hidden region. Region visibility toggles cover all regions,
  sidebar included.
- Clicking the tab bar in edit mode selects the tab bar; its inspector <!-- req:layout-edit-everything-0006 -->
  is generated from the settings schema (every tab-related field) plus
  every theme variable in the Tabs group and tab geometry lengths.
  Tab selection is word-based over key/variable names (camelCase humps
  and separators), so `editor.previewTabs` is in and table/tablet
  names are out.
- Settings tab: a generated form for every field in `settings.json` <!-- req:layout-edit-everything-0007 -->
  (369 fields, 14 sections), searchable by label/key/description,
  grouped by section, every field type rendered (boolean, select,
  multiselect, number, slider, color, text, textarea), with per-field
  reset to the schema default. New schema fields appear automatically.
- Theme tab: a generated form for every registered theme variable <!-- req:layout-edit-everything-0008 -->
  (`THEME_VARIABLES`), grouped and searchable, editing the current
  mode's overrides in `appearance.themeVars` exactly like ThemeEditor.
- Element inspector style schema is descriptor-driven (background, <!-- req:layout-edit-everything-0009 -->
  padding, radius, opacity, margin, border width/colour, font size,
  font weight, gap) so new style properties are one descriptor entry.
- No profile special cases; all of the above is general mechanism. <!-- req:layout-edit-everything-0010 -->
  Persistence is the existing settings record (localStorage + account).

## Verification <!-- req:layout-edit-everything-0011 -->

- Unit tests for the generated-form descriptors (tab field selection, <!-- req:layout-edit-everything-0012 -->
  search filtering, style descriptors).
- Headless: enter edit mode with sidebar hidden + collapsed + zen, <!-- req:layout-edit-everything-0013 -->
  assert sidebar region and tab bar are present/selectable, screenshot.
