# VS Code theme colour keys (§29 batch)

Contract: every §29 colour key that Dockflow's theme system can already
express resolves through the general colour layer — the VS Code profile
sets the exact Dark Modern hex on the shared theme var, and importing a
VS Code theme JSON maps the key onto the same var. No profile branches,
no new dependencies, no new vars in this batch (keys whose var does not
exist yet stay open and are listed below).

## Mechanism

- `packages/client/src/lib/vscode-color-map.ts` (new, constants only):
  `VSCODE_COLOR_MAP: Record<string, string>` — VS Code colour key →
  Dockflow theme var. Extracted from `theme-stack.ts` and expanded from
  35 to the full set below. `vscodeThemeProfile` in `theme-stack.ts`
  imports it; behaviour otherwise unchanged.
- `profiles/vscode/color.json` already sets most mapped vars to Dark
  Modern values; this batch adds the missing exact values for mapped
  vars the profile did not set (terminal ANSI, diff, list, input,
  menu, notifications, git decorations where a var exists).
- A §29 box flips only when both hold: (a) the key is in
  `VSCODE_COLOR_MAP`, (b) the VS Code profile colour layer sets the
  mapped var. Verified by unit test reading the real profile file.

## Keys mapped in this batch (key → var)

Activity bar (background/foreground/inactiveForeground/border/
activeBorder/activeBackground → `--activitybar-*`), activityBarBadge,
sideBar (background/foreground/border), sideBarTitle.foreground →
`--sidebar-foreground`, sideBarSectionHeader.* → sidebar section vars
where present, editor core (background/foreground/lineHighlight/
selection/cursor/line numbers/indent guide/find match + highlight),
tab (active/inactive bg+fg, border, hover, activeBorderTop),
editorGroupHeader.tabsBackground → `--tabbar-background` if present
else stays open, panel.background/border, statusBar
(background/foreground/border/item hover/remote), titleBar
(active bg/fg, border), list (active/inactive selection, hover,
focus, highlight), input (background/foreground/border/placeholder),
button (background/foreground/hover), badge, scrollbarSlider
(background/hover/active → thumb vars), terminal (background/
foreground/cursor/selection + 8 ANSI), diffEditor inserted/removed →
diff code vars, menu (background/foreground/selection/separator),
notifications (background/foreground), quickInput
(background/foreground/list focus), breadcrumb (background/foreground/
focus), editorWidget (background/border/foreground), focusBorder,
selection.background, textLink.foreground, errorForeground,
descriptionForeground, gitDecoration.* where a var exists.

Exact key→var pairs live in the map file; the unit test pins the count
and spot-checks every group.

## Staying open after this batch

Keys with no Dockflow var yet (editor word highlight / whitespace /
bracket match / gutter / error-warning-info foregrounds, minimap,
merge headers, peek view, debug toolbar, testing icons, chart line,
contrastBorder, editor hover/suggest widgets, statusBar debugging /
no-folder, titleBar inactive, panel title, tree indent guides stroke,
inputOption) — each needs a new general theme var + consumer, which is
styling-engine work, not a mapping change. They stay unchecked.

## Verification

- `.dev/tests/unit/vscode-color-keys.test.ts`: map size, every mapped var
  is a known theme var (present in `packages/client/src/index.css` or the registry),
  profile sets every flipped key's var, `vscodeThemeProfile` converts
  a fixture theme using new keys, junk values ignored.
- Biome error-level clean on touched files; bun-build syntax check.
