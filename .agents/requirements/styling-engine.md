# Styling engine — interface inventory + shared parameter checklist <!-- req:styling-engine-0001 -->

Decision: the dock must be as customisable as in any target <!-- req:styling-engine-0002 -->
replicated system and more; build the complete list of how the
interfaces are built, then from that a shared styling-engine checklist
of every parameter that must exist.

Rules that govern this document: <!-- req:styling-engine-0003 -->

- **No profile special cases.** Every look below is data (settings + <!-- req:styling-engine-0004 -->
  theme vars + profile layer JSON) over shared components. Anything a
  replicated system can express that Dockflow cannot becomes a new
  general parameter in Part 2, usable by all profiles.
- **Parameters support all styling.** If a dimension, colour, radius, <!-- req:styling-engine-0005 -->
  font, icon, spacing, material or motion value is painted anywhere in
  the shell, it is a named parameter (setting or `--var`) registered
  in the theme editor / settings schema — never a hardcoded literal
  in a component.
- **One owner per junction** for spacing: card gap OR chrome padding, <!-- req:styling-engine-0006 -->
  never both (see AGENTS.md shell-spacing rule).
- Checked boxes name the existing parameter. Unchecked boxes are the <!-- req:styling-engine-0007 -->
  build queue. Flip a box only when the parameter exists, is
  registered (theme editor or settings.yaml), is consumed by the
  shared component, and a profile or test exercises it.

Current state: theme-var registry (`packages/client/src/lib/theme-registry/`), `settings.yaml` schema, 8 built-in profiles (`.data/resourcepacks/{dockflow,macos,windows,windows-xp,vscode,claude,chatgpt,zed}/`, each a folder of layer JSONs), shell-layout regions with hidden-region support, settings scoped per profile. The one Settings app (Preferences) owns all settings, appearance included. Everything configurable; defect counts zero in CI, no budgets/baselines. <!-- req:styling-engine-0008 -->

<!-- req:styling-engine-0009 -->

---

# Part 1 — How the interfaces are built <!-- req:styling-engine-0010 -->

## 1.0 Shared anatomy (every system below) <!-- req:styling-engine-0011 -->

All six interfaces decompose into the same primitives; only parameter <!-- req:styling-engine-0012 -->
values and region visibility differ. This is the argument for one
styling engine:

<!-- req:styling-engine-0013 -->

| Primitive | Instances |
| --- | --- |
| Window chrome | titlebar / menu bar / traffic lights / caption buttons | <!-- req:styling-engine-0367 -->
| Navigation rail | activity bar, dock, taskbar, sidebar pinned list | <!-- req:styling-engine-0368 -->
| Sidebar | file tree, chat list, explorer, secondary sidebar | <!-- req:styling-engine-0369 -->
| Tab strip | editor tabs, browser tabs, document tabs | <!-- req:styling-engine-0370 -->
| Content card | editor group, chat column, canvas, panel | <!-- req:styling-engine-0371 -->
| Bottom bar | status bar, taskbar, composer, panel (terminal) | <!-- req:styling-engine-0372 -->
| Command surface | omnibar / command centre / palette / search field | <!-- req:styling-engine-0373 -->
| Transient layers | menus, context menus, dialogs, popovers, tooltips, toasts | <!-- req:styling-engine-0374 -->
| Controls | buttons, inputs, toggles, sliders, segmented controls | <!-- req:styling-engine-0375 -->
| Text surfaces | editor, terminal, chat transcript, lists/trees | <!-- req:styling-engine-0376 -->

Each primitive is parameterised by the same axes: **geometry** <!-- req:styling-engine-0014 -->
(size, position, alignment, inset), **spacing** (padding, gap,
pitch), **material** (background, translucency, blur, border,
shadow), **shape** (radius, border width), **typography** (family,
size, weight, tracking, transform), **iconography** (pack, size,
stroke, colour mode), **states** (hover, active, focus, disabled,
selected, dirty, badge), **motion** (duration, easing, entrance),
**density** and **accessibility** (target size, contrast, reduced
motion/transparency).

## 1.1 Dockflow (native profile) <!-- req:styling-engine-0015 -->

- **Layout:** merged titlebar (menubar, omnibar, global toolbar, <!-- req:styling-engine-0016 -->
  window controls), main rounded inset card with Dockview groups,
  sidebar either edge (expanded/collapsed rail), secondary panel +
  secondary sidebar, status bar, pinned-apps surface in one of
  sidebar / activity bar (side/top/bottom) / floating dock / hidden.
- **Geometry:** one spacing token `--shell-spacing` (= `--main-gap`, <!-- req:styling-engine-0017 -->
  snapped even px, floor 4px); bar height = element height + 1×
  spacing, elements flush to card edge; icon pitch = button + 1×.
- **Material:** unified shell surface (`--shell-*`), main card <!-- req:styling-engine-0018 -->
  (`--main-*`), popover material for floating layers, backdrop blur
  token `--overlay-blur`.
- **Type:** `--font-sans` / `--font-mono`, integer type scale, <!-- req:styling-engine-0019 -->
  density scales element heights (never the spacing token).
- **Icons:** Lucide Animated default pack + static pack, Simple Icons <!-- req:styling-engine-0020 -->
  file/product icons, per-panel/file mappings, custom SVG, tint
  modes, size/stroke settings.
- **Customisation exposed:** profile layer stack (layout / colour / <!-- req:styling-engine-0021 -->
  ui-icons / file-icons / context-menu), theme editor over all
  registered vars, shell-layout edit mode (drag elements between
  regions, hide regions), settings per profile, keybindings,
  context-menu config, highlight/tab style enums.

## 1.2 macOS (Sonoma/Sequoia/Tahoe) <!-- req:styling-engine-0022 -->

- **Layout:** menu bar top (Apple menu, app menus, status icons, <!-- req:styling-engine-0023 -->
  clock; translucent material, 24–28px), traffic lights top-left
  (12px dots, 20px pitch), sidebar with vibrancy material and
  source-list rows, toolbar merged into titlebar, content area,
  floating Dock bottom/left/right (never top), no status bar.
- **Dock:** floating rounded-rect material (translucent, blur ~24px, <!-- req:styling-engine-0024 -->
  hairline light border, radius ~16–20px at default size), icon size
  slider 16–128px, magnification on/off + max size slider, position
  bottom/left/right, auto-hide, running indicators on/off, animate
  opening apps, minimise effect (genie/scale), minimise into app
  icon, recent apps section, separator before Trash/Downloads
  stacks, right-click menu (Options → Keep in Dock / Open at Login /
  Show in Finder, Dock settings shortcut), drag reorder, drag off to
  remove, badge counts, tooltip labels above icons, bounce on
  attention.
- **Material:** vibrancy (sidebar/menu/popover materials with <!-- req:styling-engine-0025 -->
  saturation boost), Liquid Glass (Tahoe: refractive edges,
  specular highlight), accent colour system-wide, light/dark/auto,
  reduce transparency / increase contrast accessibility switches.
- **Type:** SF Pro, 13px UI default, semibold sidebar headers, <!-- req:styling-engine-0026 -->
  uppercase tracking on section labels in some apps.
- **Customisation exposed:** Appearance (light/dark/auto, accent, <!-- req:styling-engine-0027 -->
  highlight colour), Dock & Menu Bar settings (size, magnification,
  position, auto-hide, indicators, recents, menu bar items),
  sidebar icon size, scroll bar behaviour, window tinting.

## 1.3 Windows 11 (Fluent) <!-- req:styling-engine-0028 -->

- **Layout:** taskbar bottom (48px, acrylic/mica material, centred <!-- req:styling-engine-0029 -->
  Start/search/task-view/widgets/pinned/running icons, system tray
  right with clock), titlebar with caption buttons right
  (minimise/maximise/close, 46×32px, close hover red), snap layouts
  on maximise hover, rounded window corners (8px), mica backdrop.
- **Taskbar:** alignment centre/left, auto-hide, badges on/off, <!-- req:styling-engine-0030 -->
  flashing on attention, labels (never/always/when full — Win11
  23H2+ uncombine), search box/icon/hidden, Task View / Widgets /
  Copilot buttons on/off, system tray icon overflow, corner
  overflow, multiple displays (show on all/main, buttons per
  display), right-click → Taskbar settings, jump lists, thumbnail
  previews on hover, running underline indicator (long = active,
  short = running), drag reorder.
- **Material:** Mica (window backdrop tinted by wallpaper), Acrylic <!-- req:styling-engine-0031 -->
  (transient surfaces, blur + noise + tint), reveal highlight on
  hover, accent colour, light/dark/custom (separate app/system
  mode), transparency effects toggle.
- **Type:** Segoe UI Variable, 12–14px UI, semibold headers. <!-- req:styling-engine-0032 -->
- **Customisation exposed:** Personalisation → Colours (mode, <!-- req:styling-engine-0033 -->
  accent, transparency, titlebar accent), Taskbar (alignment,
  behaviours, items, tray), Start layout, themes (.themepack),
  snap settings, accessibility contrast themes.

## 1.3b Windows XP (Luna) <!-- req:styling-engine-0034 -->

- **Layout:** blue gradient taskbar bottom (34px, green labelled <!-- req:styling-engine-0035 -->
  Start pill left, labelled task buttons, tray/clock right), blue
  gradient title bar with bold white title and caption buttons
  right (21px, blue minimise/maximise, red close), beige
  `#ece9d8` surfaces, status bar hidden (taskbar carries it).
- **Type:** Tahoma 13px UI, Lucida Console mono. Sound cues on. <!-- req:styling-engine-0036 -->
- **Customisation exposed:** Start button surface/label via <!-- req:styling-engine-0037 -->
  `--activitybar-start-*` theme vars (general, any profile).

## 1.4 VS Code (Dark Modern) <!-- req:styling-engine-0038 -->

- **Layout:** title bar (command centre search, layout controls, <!-- req:styling-engine-0039 -->
  window controls; customisable), activity bar (left/right/top/
  bottom/hidden, 48px, 24px Codicons, active 2px edge border,
  badges), primary sidebar (300px default, view headers 11px
  uppercase, sections Open Editors/Outline/Timeline), editor groups
  with 35px tab bar (rounded pill tabs, dirty
  dot, preview italic), panel bottom (terminal/problems/output),
  secondary sidebar, status bar 22px (Dark Modern `#181818`, 12px), minimap, breadcrumbs.
- **Material:** flat opaque surfaces, 1px borders `#2b2b2b`, no <!-- req:styling-engine-0040 -->
  blur/shadow except menus/popovers, focus border accent `#0078d4`.
- **Type:** Segoe WPC/Segoe UI 13px UI, Consolas/Cascadia mono, <!-- req:styling-engine-0041 -->
  editor 14px.
- **Customisation exposed:** workbench colour customisations <!-- req:styling-engine-0042 -->
  (~800 colour keys), token colours, icon themes (product + file),
  `workbench.activityBar.location`, `window.titleBarStyle`,
  `workbench.statusBar.visible`, layout controls, Customize Layout
  menu, profiles (settings/keybindings/snippets/extensions per
  profile), `window.zoomLevel`, density via font sizes, custom CSS
  only via extensions. Full inventory: `.agents/requirements/vscode.md`.

## 1.5 Claude (claude.ai / desktop) <!-- req:styling-engine-0043 -->

- **Layout:** left sidebar (new chat, search, recents list, account <!-- req:styling-engine-0044 -->
  footer; collapsible to icon rail), centred chat column
  (~768px max), composer card bottom of column (rounded, border,
  attach/model/tools inside), minimal top bar (model picker, share),
  artifact side panel right.
- **Material:** warm off-white / dark warm grey surfaces, subtle <!-- req:styling-engine-0045 -->
  borders, soft shadows on composer, serif display accents
  (Tiempos-like) for headings, coral accent `#d97757`.
- **Type:** sans UI ~15–16px, serif for assistant prose headings, <!-- req:styling-engine-0046 -->
  generous line height.
- **Customisation exposed:** light/dark/system, accent (limited), <!-- req:styling-engine-0047 -->
  sidebar collapse, chat width is fixed; almost everything else is
  brand-fixed — the profile must still express it as parameters.

## 1.6 ChatGPT <!-- req:styling-engine-0048 -->

- **Layout:** left sidebar (new chat, search, library, GPTs, <!-- req:styling-engine-0049 -->
  recents grouped by date, account footer; collapsible), top bar
  (model picker left, share/temporary right), centred column
  (~768px), composer pill/card with attach/tools/voice/send inside,
  user bubbles right-aligned grey, assistant prose full-width.
- **Material:** neutral grey surfaces (`#212121` dark / white <!-- req:styling-engine-0050 -->
  light), sidebar slightly darker, hairline borders, large radii
  (composer ~24–28px, bubbles ~20px), minimal shadow.
- **Type:** Söhne-like sans 16px, 1.75 line height prose. <!-- req:styling-engine-0051 -->
- **Customisation exposed:** light/dark/system, accent colour <!-- req:styling-engine-0052 -->
  (newer), sidebar collapse, voice/personality settings; layout is
  brand-fixed.

## 1.7 Dock / taskbar / activity bar — parameter comparison <!-- req:styling-engine-0053 -->

The three navigation rails are one primitive with different <!-- req:styling-engine-0054 -->
parameter values. Every row must be a Dockflow parameter:

<!-- req:styling-engine-0055 -->

| Parameter | macOS Dock | Win11 taskbar | VS Code activity bar | Dockflow |
| --- | --- | --- | --- | --- |
| Placement | bottom/left/right, floating | bottom (edge-flush) | left/right/top/bottom/hidden | sidebar/activity side/top/bottom/floating/hidden | <!-- req:styling-engine-0377 -->
| Top placement | no | no (registry only) | yes | **yes (dock + activity)** | <!-- req:styling-engine-0378 -->
| Alignment along edge | centre (fixed) | centre/left | start (fixed) | start/centre/end | <!-- req:styling-engine-0379 -->
| Edge offset | ~5px float | 0 flush | 0 flush | `general.pinnedDockOffset` | <!-- req:styling-engine-0380 -->
| Icon/button size | 16–128 slider | fixed 48 bar, small mode | 48 bar / 24 icon | dock 16–128, activity vars | <!-- req:styling-engine-0381 -->
| Magnification | on/off + max size | no | no | on/off + scale 1–2.5 | <!-- req:styling-engine-0382 -->
| Auto-hide | yes | yes | hide only | dock auto-hide; activity hidden placement | <!-- req:styling-engine-0383 -->
| Labels | tooltip only | never/always/full | tooltip only | labels toggle + tooltips | <!-- req:styling-engine-0384 -->
| Running indicator | dot on/off | underline long/short | active border + badge | dot toggle + badge + highlight style | <!-- req:styling-engine-0385 -->
| Badges | count | count/flash | count | count (git changes) | <!-- req:styling-engine-0386 -->
| Separator / sections | recents + Trash | tray section | account/settings bottom | separator + settings toggle | <!-- req:styling-engine-0387 -->
| Start/search in bar | no | Start + search box | command centre in titlebar | start button + omnibar in activity bar | <!-- req:styling-engine-0388 -->
| Material | translucent blur, hairline, radius | acrylic, top border | flat, 1px border | `--dock-*` / `--activitybar-*` vars | <!-- req:styling-engine-0389 -->
| Drag reorder | yes | yes | yes | yes, all surfaces | <!-- req:styling-engine-0390 -->
| Right-click options | position/hide/magnify | taskbar settings | hide/move views | Dock submenu (position/align/hide/magnify/labels) | <!-- req:styling-engine-0391 -->
| Minimize/open animation | genie/scale, bounce | thumbnail preview | none | motion tokens; bounce/preview in checklist | <!-- req:styling-engine-0392 -->
| Multi-display | per-display dock | per-display taskbar | n/a | n/a (single window) | <!-- req:styling-engine-0393 -->

<!-- req:styling-engine-0056 -->

---

# Part 2 — Shared styling engine checklist <!-- req:styling-engine-0057 -->

## A. Token foundations <!-- req:styling-engine-0058 -->

- [x] Colour tokens are CSS vars registered in <!-- req:styling-engine-0059 -->
  (235 vars) and editable in the theme editor
- [x] Every var has dark + light values <!-- req:styling-engine-0060 -->
- [x] Vars chain (`--dock-background: var(--popover)`) so palette <!-- req:styling-engine-0061 -->
  changes propagate
- [x] Length vars carry min/max/step for editor sliders <!-- req:styling-engine-0062 -->
- [x] Text vars get structured editors instead of free text <!-- req:styling-engine-0063 -->
  (`ThemeVarStructuredEditor` over pure `plugins/appearance/functions/`:
  shadow layers, font-stack list with preview, keyword enums
  (transform/border-style/align/display/weight), easing presets +
  control points, filter amount, OpenType feature toggles, length
  expressions (number+unit / var reference / calc multiplier /
  keyword); Raw toggle keeps every CSS value expressible)
- [x] Registry/CSS drift gate in verify: <!-- req:styling-engine-0064 -->
  generated defaults checked against the registry, hand-written
  registered defaults in unconditional `index.css` blocks fail,
  Tailwind `@theme` namespace values must mirror registry defaults,
  profile-layer vars must be registered; drift count is zero
- [x] CSS defaults generated from the registry <!-- req:styling-engine-0065 -->
  (`.dev/scripts/generate-theme-css.ts`, `bun run theme:css` →
  `packages/client/src/theme-defaults.generated.css`: `:root` = every dark default,
  `.light` = light diffs; imported by `index.css`, which keeps only
  derived/unregistered vars and conditional mode bundles — density,
  material, tab style, colour vision — on top; freshness +
  no-hand-duplicate gated by `theme-drift.ts`, mechanism pinned by
  `.dev/tests/unit/theme-css-generation.test.ts`), no unregistered `--*`
  consumed in shell CSS, no registered var unconsumed — both halves
  gated 2026-12-28 (`theme-drift.ts`: consumed-but-unregistered-and-
  undefined vars fail, runtime/vendor `--available-*`/`--toast-*` exempt,
  `--omnibar-backdrop(-filter)` + `--window-overview-minimap-*` registered
  with CSS defaults, `--tree-depth` set per tree row; registered var with
  no `var()`/Tailwind/quoted consumption in packages/client/src/ fails, reasoned allowlist
  for density-tab/material-noise/diff-import/titlebar+statusbar-height/
  density-pad; dead account-menu-width, setup-checklist-gap,
  window-control cluster padding and diff gutter vars wired)
- [x] Token aliases/deprecation path for renamed vars in saved <!-- req:styling-engine-0066 -->
  profiles: `THEME_VAR_ALIASES` (`packages/client/src/lib/theme-var-aliases.ts`) +
  `migrateThemeVars` on read (saved overrides in
  `parseThemeOverrides`, profile layers in stack merge; current name
  wins, alias dropped, `var(--old)` references rewritten, storage
  self-heals on next save). First renames landed:
  `--window-control-{foreground,hover-background,size}` →
  `--window-control-{glyph-foreground,button-hover-background,disc-size}`,
  legacy registry/CSS/profile entries removed
- [x] Alpha is part of the colour value, never a separate opacity <!-- req:styling-engine-0067 -->
  hack in components (hex alpha digits, `/ alpha`, mix alpha scaling;
  picker emits #rrggbbaa, `withAlpha` rewrites the value itself)
- [x] Contrast pairs declared per token pair (: <!-- req:styling-engine-0068 -->
  every `*-foreground` on its surface, AA 4.5:1, soft tiers + ring
  3:1); theme editor warns below WCAG AA (see §K)
- [x] Colour format freedom: hex/rgb/hsl/oklch/oklab/lab/lch/ <!-- req:styling-engine-0069 -->
  color()/color-mix() (srgb, srgb-linear, oklab, oklch interpolation,
  premultiplied alpha, percentage normalisation) and the 148 named
  colours all parse in `parseCssColor`, so canvas consumers (Monaco,
  xterm, Mermaid) accept every format CSS does; `isCssColor` is the
  one validator for settings/theme values

## B. Layout regions & geometry <!-- req:styling-engine-0070 -->

- [x] Region visibility: titlebar/statusbar/sidebar hidden via <!-- req:styling-engine-0071 -->
  shell-layout `hiddenRegions`, edit mode still shows them
- [x] Sidebar side left/right (`appearance.sidebarPosition`), <!-- req:styling-engine-0072 -->
  width, collapsed rail width (`--sidebar-width-icon`)
- [x] Secondary panel on/off + location + toggle location <!-- req:styling-engine-0073 -->
- [x] Secondary sidebar on/off + side + width + toggle location <!-- req:styling-engine-0074 -->
- [x] Titlebar/statusbar placement full vs inset <!-- req:styling-engine-0075 -->
- [x] Main card inset (`--main-inset`), radius (`--main-radius`), <!-- req:styling-engine-0076 -->
  corners enum (`appearance.mainCorners`)
- [x] Floating window radius (`--floating-radius`) + corners enum <!-- req:styling-engine-0077 -->
- [x] Bar heights: `--chrome-titlebar-height`, <!-- req:styling-engine-0078 -->
  `--chrome-statusbar-height`, element heights per bar
- [x] Pinned placement enum incl. hidden; activity bar side <!-- req:styling-engine-0079 -->
- [x] Panel sidebar resize handles: shared `PanelSidebar` <!-- req:styling-engine-0080 -->
  (drag/arrow keys/double-click reset), per-panel persisted width
  (`general.panelSidebarWidths`), handle vars
  `--panel-sidebar-handle-*`; adopted by 3D/PCB/Music/CAD/Browser/
  Document/PDF/Slide sidebars, remaining fixed sidebars migrate on touch
- [x] Region resize handles with per-region min/max width vars <!-- req:styling-engine-0081 -->
  (`--sidebar-min/max-width` read by ui/sidebar,
  `--secondary-panel-min/max-size` = Dockview edge minimum/maximum,
  max 0 = unbounded; panel sidebars above)
- [x] Panel minimum size vars (`--panel-min-width` 240px / <!-- req:styling-engine-0366 -->
  `--panel-min-height` 160px, 0 = opt out): Dockview constraints on every grid
  panel's group (enforced object; panel-api setConstraints is a no-op in
  dockview 8.11.1) in the one panel renderer, same tokens as the floating
  overlay's CSS minimum + explicit size correction below them (overlay floor
  hardcoded 20px, ignores constraints); edge keeps `--secondary-panel-min-size` (#1842)
- [x] Sidebar header/footer heights as vars <!-- req:styling-engine-0082 -->
  (`--sidebar-header-height` + `--sidebar-footer-height` min-height,
  defaults to the chrome element height)
- [x] Panel (bottom) default height + min/max vars <!-- req:styling-engine-0083 -->
  (`--secondary-panel-default-height/-width`,
  `--secondary-sidebar-default-width`, min/max above; layout.ts reads
  them live via `computedThemeVar`, stock fallbacks 240/320/280/96)
- [x] Split sash width / hover width / colour vars <!-- req:styling-engine-0084 -->
  (`--sash-line-width` painted line, `--sash-hit-extent` grab area,
  `--sash-color`/`--sash-hover-color` feeding Dockview's sash vars)
- [x] Window edge resize zone + snap distance (Tauri shell): <!-- req:styling-engine-0085 -->
  `--window-resize-zone` / `--window-snap-distance` theme vars,
  eight native edge handles start the OS resize drag, moves snap
  to monitor edges (`WindowEdgeResizeHandles`, pure geometry in
  `window-resize-direction` / `snap-window-rect`, unit-tested)
- [x] Zoom level setting scaling all geometry (VS Code <!-- req:styling-engine-0086 -->
  `window.zoomLevel` equivalent): general theme-managed
  `appearance.uiScale` 50–200% slider, CSS `zoom` on the root
  scales px + rem independent of browser zoom, step ladder
  50/67/75/80/90/100/110/125/150/175/200 on
  `view.zoom-in/out/reset` (`mod+alt+=/-/0`); resolver clamp and
  slider bounds pinned equal by unit test)
- [x] Per-region density override (compact sidebar, comfortable <!-- req:styling-engine-0087 -->
  content): `appearance.densitySidebar/Titlebar/Statusbar/Main`
  (inherit/compact/comfortable/spacious, theme-managed) stamp
  `html[data-density-region-*]`; CSS rewrites the full `--density-*`
  bundle scoped to the region container (main = `.dockflow-main-card`)
  after the per-surface blocks, so a region wins inside itself only;
  bar heights stay global)

## C. Spacing system <!-- req:styling-engine-0088 -->

- [x] Single token `--shell-spacing` = `--main-gap`, snapped even <!-- req:styling-engine-0089 -->
  px, 4px floor
- [x] One owner per junction (gap OR padding, never both) <!-- req:styling-engine-0090 -->
- [x] Icon pitch = button + 1× spacing on every chrome surface <!-- req:styling-engine-0091 -->
- [x] Tab spacing documented multiple (`--tab-spacing` 1.5×) <!-- req:styling-engine-0092 -->
- [x] Spacing scale tokens for panel interiors (4/8/12/16/24) <!-- req:styling-engine-0093 -->
  derived from the one token, used by all panels
- [x] List/tree row height + indent vars per density <!-- req:styling-engine-0094 -->
  (`--tree-row-height` chains `--density-row-height`, compact 0.75x;
  indent is the theme-managed `workbench.treeIndent` setting)
- [x] Form control padding/gap vars (`--input-padding-y`, <!-- req:styling-engine-0095 -->
  `--textarea-padding-x/-y`, `--select-padding-x/-y` chaining input
  padding, `--form-field/-group/-set/-content-gap`; consumed by
  data-slot rules, VS Code ships tighter geometry as data)
- [x] Spacing scale tokens for panel interiors (`--space-xs/sm/md/ <!-- req:styling-engine-0096 -->
  lg/xl/2xl` = 1/2/3/4/6/8x `--shell-spacing`, Spacing group)
- [x] List/tree row height + indent vars (`--list-row-height[-sm/-lg]` <!-- req:styling-engine-0097 -->
  chain to density rows, `--list-row-padding-x/-gap`, `--tree-indent/
  -inset/-guide-width/-guide-color` on sidebar sub-menus)
- [x] Form gap vars (`--form-field/-group/-section-gap` on field <!-- req:styling-engine-0098 -->
  slots; control padding vars are §S)
- [x] Geometry probe asserting equal junction spacing headlessly <!-- req:styling-engine-0099 -->
  (`.dev/scripts/geometry-probe-headless.ts`: e2e sign-in, live rect
  collection, shared §X engine, exit 1 on fail)
- [ ] Geometry probe: remaining part — Remaining: per-profile runs (§Y). <!-- req:styling-engine-0394 -->

## D. Colour & material <!-- req:styling-engine-0100 -->

- [x] Core palette (26 vars: background…scrollbar) <!-- req:styling-engine-0101 -->
- [x] Shell palette (sidebar/shell/main/titlebar/statusbar) <!-- req:styling-engine-0102 -->
- [x] Accent colour setting + highlight colour var <!-- req:styling-engine-0103 -->
- [x] Overlay blur var; omnibar backdrop style/blur/colour/opacity <!-- req:styling-engine-0104 -->
- [x] Dock material vars (`--dock-background/border/blur/shadow`) <!-- req:styling-engine-0105 -->
- [x] Activity bar colours incl. inactive fg, active border, badge <!-- req:styling-engine-0106 -->
- [x] Material presets as data: `appearance.material` <!-- req:styling-engine-0107 -->
  flat/acrylic/mica/vibrancy/liquid-glass = bundles of `--material-*`
  vars (blur/saturation/tint/noise/edge highlight, theme-editor group
  Material); explicit var values win over the preset
- [x] Backdrop saturation var `--material-saturation` (dock + material surfaces) <!-- req:styling-engine-0108 -->
- [x] Noise/grain var `--material-noise-opacity` (acrylic preset) <!-- req:styling-engine-0109 -->
- [x] Specular edge highlight var `--material-edge-highlight` (liquid-glass preset) <!-- req:styling-engine-0110 -->
- [x] Window backdrop tint follows accent/wallpaper (mica): <!-- req:styling-engine-0111 -->
  `--window-backdrop-tint/-strength/-image/-size/-position` layers on
  the app root; mica preset tints from `--dockflow-accent`, Windows
  profile ships mica as data
- [x] Reduce-transparency switch `appearance.reduceTransparency` + OS `prefers-reduced-transparency`, collapses materials to opaque <!-- req:styling-engine-0112 -->
- [x] Increase-contrast switch `appearance.increaseContrast` + OS `prefers-contrast: more` <!-- req:styling-engine-0113 -->
- [x] Forced-colours (Windows HC) mapping to Canvas/Highlight/LinkText system colours <!-- req:styling-engine-0114 -->

## E. Typography <!-- req:styling-engine-0115 -->

- [x] `--font-sans`, `--font-mono` vars; UI font size setting <!-- req:styling-engine-0116 -->
- [x] Sidebar header size/weight/transform/letter-spacing vars <!-- req:styling-engine-0117 -->
- [x] Status bar font size var; chat font size/line height vars <!-- req:styling-engine-0118 -->
- [x] Editor/terminal font size settings <!-- req:styling-engine-0119 -->
- [x] Type scale tokens `--text-xs…--text-4xl`, `--text-display` vars (Typography group, theme editor) <!-- req:styling-engine-0120 -->
- [x] Font weight tokens `--font-weight-normal/medium/semibold/bold` <!-- req:styling-engine-0121 -->
- [x] Line-height tokens `--leading-ui/prose/code/list` <!-- req:styling-engine-0122 -->
- [x] Letter-spacing tokens `--tracking-tighter…widest` + role `--tracking-header/label/body` <!-- req:styling-engine-0123 -->
- [x] Serif/display font vars `--font-serif`, `--font-display` <!-- req:styling-engine-0124 -->
- [x] Font feature settings var `--font-feature-settings` on body <!-- req:styling-engine-0125 -->
- [x] Per-surface font vars `--font-sidebar/--font-tabs/--font-statusbar` <!-- req:styling-engine-0126 -->
- [x] Text truncation/fade width var for tab/list labels <!-- req:styling-engine-0127 -->

## F. Iconography <!-- req:styling-engine-0128 -->

- [x] UI icon packs (animated/static), file icon packs <!-- req:styling-engine-0129 -->
- [x] Per-panel + per-file icon mappings, custom SVG icons <!-- req:styling-engine-0130 -->
- [x] Icon size + stroke width settings; colour mode + tint; exactly <!-- req:styling-engine-0131 -->
  three icon-size tokens (`--icon-size-sm` / `--icon-size` /
  `--icon-size-lg`, contract in appearance.md) drive every
  lucide/animated icon, `appearance.iconSize` feeds the base token
- [x] Animate-icons toggle, reduced-motion respect <!-- req:styling-engine-0132 -->
- [x] Activity/dock icons resolve through the three shared <!-- req:styling-engine-0133 -->
  icon-size tokens (no surface-specific icon-size vars)
- [x] Icon pack format documented + importable (native <!-- req:styling-engine-0134 -->
  `dockflow-icon-pack` v1 JSON with inline SVGs + panel/file/folder
  mappings, export round-trips; VS Code file icon themes (Seti shape:
  extensions/names/folder names/generic) and product icon themes
  (Codicons shape: panel aliases as data) import with their SVG files
  selected alongside, font-glyph definitions reported skipped;
  `packages/client/src/lib/icon-pack/`, contract below,
  Settings → Profiles → Icons import/export)
- [x] Icon container shape var (squircle/circle/square, macOS <!-- req:styling-engine-0135 -->
  app-icon mask) for dock buttons
- [x] Icon shadow var (dock icons) <!-- req:styling-engine-0136 -->
- [x] Badge position/size/font vars shared by all rails <!-- req:styling-engine-0137 -->
- [x] Empty-state illustration size/opacity vars <!-- req:styling-engine-0138 -->

## G. Shape, border, shadow <!-- req:styling-engine-0139 -->

- [x] `--radius`, `--border-width`, `--ring-width` vars <!-- req:styling-engine-0140 -->
- [x] Per-surface radius: main, floating, tab, omnibar, chip, <!-- req:styling-engine-0141 -->
  dock, dock button, chat bubble/composer/row
- [x] Shadow scale `--shadow-sm/md/lg`; dock + composer shadow vars <!-- req:styling-engine-0142 -->
- [x] Focus ring: one 2px `var(--ring)` everywhere <!-- req:styling-engine-0143 -->
- [x] Radius scale tokens `--radius-xs/sm/md/lg/xl/2xl/3xl/4xl/full` derived from <!-- req:styling-engine-0144 -->
  `--radius`, each registered + independently overridable;
  Tailwind `rounded-*` resolves through them
- [x] Border style vars `--border-style` (controls) + <!-- req:styling-engine-0145 -->
  `--transient-border-style` (menus/dialogs/popovers)
- [x] `--menu/dialog/popover-radius` + `--menu/dialog/popover-shadow` <!-- req:styling-engine-0146 -->
  vars, consumed centrally by data-slot in index.css
- [x] `--button-radius` / `--input-radius` independent of `--radius` <!-- req:styling-engine-0147 -->
  (default to `--radius-lg`)
- [x] Concentric-radius rule encoded: `--menu-item-radius` = <!-- req:styling-engine-0148 -->
  `max(0px, --menu-radius − --menu-padding)`, computed not hand-set;
  dialog footer follows `--dialog-radius`
- [x] Radius scale tokens (xs/sm/md/lg/xl/2xl/3xl/4xl/full) derived from `--radius`; every surface radius default derives from it too (flush surfaces square), bare `rounded` rebound to `--radius-sm` <!-- req:styling-engine-0149 -->
- [x] Border style var (solid/dashed) per surface class <!-- req:styling-engine-0150 -->
- [x] Menu/dialog/popover radius + shadow vars (currently shared) <!-- req:styling-engine-0151 -->
- [x] Button/input radius vars independent of `--radius` <!-- req:styling-engine-0152 -->
- [x] Concentric-radius rule encoded: inner radius = outer − <!-- req:styling-engine-0153 -->
  inset, computed not hand-set (`--menu-item-radius`,
  `--dock-button-radius` = dock radius − dock padding,
  `--omnibar-chip-radius` = pill radius − shell spacing, all
  floored at 0; explicit profile/editor values win)

## H. Motion <!-- req:styling-engine-0154 -->

- [x] `--motion-*` duration/easing tokens registered as theme vars <!-- req:styling-engine-0155 -->
  (fast/base/slow/sidebar/dock/skeleton + standard/emphasized/spring/
  dock easings); motion setting system/full/reduced/off; OS
  reduced-motion collapses durations and always wins over vars
- [x] Panel switches instant; colour/opacity/transform transitions <!-- req:styling-engine-0156 -->
- [x] Entrance/exit animation per transient layer as token choice <!-- req:styling-engine-0157 -->
  (`appearance.menuMotion/dialogMotion/toastMotion` fade-zoom/fade/
  slide/none, theme-managed, stamped html data attrs; keyframes in
  index.css over `--motion-enter-scale/-offset`; dock reveal keeps
  `--motion-duration-dock`/`--motion-ease-dock`)
- [x] Dock easing var (`--motion-ease-dock`) <!-- req:styling-engine-0158 -->
- [ ] Dock easing var (`--motion-ease-dock`); neighbour falloff curve open: remaining part — Remaining: neighbour falloff curve open <!-- req:styling-engine-0395 -->
- [x] Dock bounce/attention animation + setting <!-- req:styling-engine-0159 -->
  (`general.pinnedDockAttention` none/bounce/pulse on launch from the
  floating dock, `--motion-duration-attention`/`--dock-attention-height`
  vars; macOS profile ships bounce as data)
- [x] Minimize effect choice (genie/scale/none) for windows <!-- req:styling-engine-0160 -->
  (`appearance.windowMinimizeEffect`, theme-managed, tiled + floating,
  restore plays it in reverse; `--motion-duration-minimize`/
  `--window-minimize-scale`/`--window-minimize-genie-skew` vars,
  reduced motion wins; macOS ships genie, Windows scale, VS Code
  none as data; `.agents/requirements/styling-minimize-effect.md`)
- [x] Sidebar slide duration var (`--motion-duration-sidebar`) <!-- req:styling-engine-0161 -->
- [x] Skeleton pulse speed var (`--motion-skeleton-duration`) <!-- req:styling-engine-0162 -->
- [x] Cursor style/blink settings (`editor.cursorStyle` six Monaco <!-- req:styling-engine-0163 -->
  shapes + `editor.cursorBlinking` smooth/blink/phase/expand/solid,
  reduced motion forces solid; terminal `terminal.cursorStyle` +
  `terminal.cursorBlink`; neither Monaco nor xterm exposes a blink
  rate, so rate stays engine-owned)

## I. States & interaction styling <!-- req:styling-engine-0164 -->

- [x] Highlight style enum (active indication) consistent UI-wide <!-- req:styling-engine-0165 -->
  + highlight colour/fill/width/glow vars <!-- req:styling-engine-0166 -->
- [x] Tab style = shape only, separate from highlight <!-- req:styling-engine-0167 -->
- [x] Hover/active surfaces via shell-accent vars <!-- req:styling-engine-0168 -->
- [x] Disabled opacity var <!-- req:styling-engine-0169 -->
- [x] Selection colour var; editor/terminal selection vars <!-- req:styling-engine-0170 -->
- [x] Pressed scale var `--pressed-scale` (button:active) <!-- req:styling-engine-0171 -->
- [x] Drag ghost `--drag-ghost-opacity` + drop indicator `--drop-indicator-*` vars <!-- req:styling-engine-0172 -->
- [x] Drop-target highlight style enum (`appearance.dropTargetStyle` <!-- req:styling-engine-0173 -->
  outline/fill/outline-fill/dashed, theme-managed, stamped
  `html[data-drop-target-style]`; governs `[data-drop-indicator]` and
  Dockview's drag-over overlay via `--drop-indicator-*` vars)
- [x] Dirty indicator shape/colour vars (`--tab-dirty-indicator` <!-- req:styling-engine-0174 -->
  colour + `--dirty-indicator-size/-radius/-rotation`: radius 0 =
  square, 999px = circle, rotation 45deg = diamond; consumed by the
  tab dot and any `[data-dirty-dot]`)
- [x] Error/warning/info/success surface vars <!-- req:styling-engine-0175 -->
  (`--status-{error,warning,info,success}-background/-foreground/
  -border`, States theme group, tinted mixes of the core colours;
  consumed by alert variants, typed toasts and the offline banner)
- [x] Link `--link-color/--link-hover-color/--link-underline-offset` vars <!-- req:styling-engine-0176 -->
- [x] Scrollbar `--scrollbar-width/--scrollbar-hover-width/--scrollbar-thumb-radius` vars <!-- req:styling-engine-0177 -->

## J. Density & sizing <!-- req:styling-engine-0178 -->

- [x] Density enum as preset bundle over registered `--density-*` <!-- req:styling-engine-0179 -->
  theme vars (26 inputs; explicit var wins over preset), scaling
  element heights, never spacing token
- [x] Chrome element height with 24px target floor <!-- req:styling-engine-0180 -->
- [x] Density per surface class (chrome, lists, forms, chat) <!-- req:styling-engine-0181 -->
- [x] Minimum target size var enforced in geometry probe <!-- req:styling-engine-0182 -->
  (`--min-target-size` stock 24px floors chrome element height,
  collapsed rail and the global button minimum; probe emits
  `target-size` fail measurements for bar elements / pinned buttons
  below the live token, overlay readout shows it; VS Code ships
  22px as data for its status bar)
- [x] Touch mode: larger targets + spacing multiplier <!-- req:styling-engine-0183 -->
- [x] Density per surface class (`appearance.densityChrome/Lists/ <!-- req:styling-engine-0184 -->
  Forms/Chat`, inherit = global; theme-managed, stamped
  `html[data-density-*]`; CSS surface blocks after the global bundle
  rewrite only that class's var subset — chrome writes
  `--chrome-control-height`, forms the control vars, so neither leaks
  into the other)
- [x] Touch mode (`appearance.touchMode`, theme-managed): 44px <!-- req:styling-engine-0185 -->
  `--min-target-size` + `--touch-spacing-multiplier` 1.5 on the one
  shell gap, so every junction grows equally; explicit var values win

## K. Accessibility parameters <!-- req:styling-engine-0186 -->

- [x] Focus ring token + global `:focus-visible` <!-- req:styling-engine-0187 -->
- [x] Reduced motion (setting + OS) <!-- req:styling-engine-0188 -->
- [x] Contrast checker over registered colour pairs in theme <!-- req:styling-engine-0189 -->
  editor (summary + per-row badge, click-to-search) + verify report
  (`.dev/scripts/contrast-audit.ts` on the same `packages/client/src/lib/contrast/`
  engine, output unchanged by the refactor)
- [x] Reduce transparency / increase contrast switches (§D) <!-- req:styling-engine-0190 -->
- [x] Colour-blind safe accent presets (`appearance.accentPreset`: <!-- req:styling-engine-0191 -->
  Okabe-Ito blue/sky/green/orange/vermillion/purple, theme-managed;
  a preset wins over the custom `appearance.accentColor`)
- [x] Font size floor + text scaling independent of zoom <!-- req:styling-engine-0192 -->
  (`appearance.fontSize` text scaling, `appearance.fontSizeFloor`
  minimum raised over it, both independent of `appearance.uiScale`
  whole-interface zoom; theme-managed, stamped `data-font-size`)
- [x] Tooltip delay + enable settings + `--tooltip-max-width` var <!-- req:styling-engine-0193 -->

## L. Titlebar / menu bar / window controls <!-- req:styling-engine-0194 -->

- [x] Titlebar bg/fg/border/height/element-height/align vars <!-- req:styling-engine-0195 -->
- [x] Window controls: one renderer, macos/windows/custom presets <!-- req:styling-engine-0196 -->
  over the `--window-control-*` parameter set (button box, disc,
  glyph, order, hover/disabled), functional actions
- [x] Menubar as shell element; toolbar-actions element <!-- req:styling-engine-0197 -->
- [x] Menu bar item padding/font vars (`--menubar-item-padding-x` <!-- req:styling-engine-0198 -->
  defaults to 1.5x shell spacing, `--menubar-gap`,
  `--menubar-item-font-size/-weight/-radius/-hover-background`;
  status-bar menubar keeps `--statusbar-item-padding-x`)
- [x] Traffic-light glyph colour/size/opacity/stroke + hover vars <!-- req:styling-engine-0199 -->
- [x] Caption button width/height/radius vars (Windows preset 46px × full height) <!-- req:styling-engine-0200 -->
- [x] Title text alignment/font vars (`window-title` shell element <!-- req:styling-engine-0201 -->
  over the `window.title` template / active panel; `--window-title-*`
  align/font/size/weight/colour/spacing/transform/max-width/opacity;
  macOS profile centres and Windows left-aligns as data)
- [x] Layout-controls cluster styling vars <!-- req:styling-engine-0202 -->
  (`--layout-controls-size/-icon-size/-radius`; in title/status bars
  the button box follows `--chrome-element-height` per the spacing
  contract, the size var governs sidebar/standalone placement)
- [x] Command-centre (centred omnibar) width/radius vars <!-- req:styling-engine-0203 -->
  (`--omnibar-width-header/-min-width/-max-width` §Q + omnibar
  radius var)

## M. Sidebar <!-- req:styling-engine-0204 -->

- [x] Sidebar palette (bg/fg/accent/border/ring), border width <!-- req:styling-engine-0205 -->
- [x] Header height/font/icon-display vars <!-- req:styling-engine-0206 -->
- [x] Section switcher (Explorer/Source Control/Repository/ <!-- req:styling-engine-0207 -->
  Outline/Search) as general component
- [x] Sidebar material vars separate from shell (vibrancy): <!-- req:styling-engine-0208 -->
  `--sidebar-material-background/-blur/-saturation` on the sidebar
  region container, stock transparent; macOS profile ships vibrancy +
  sidebar material as data; reduce-transparency collapses it
- [x] Tree row height/indent/guide-line vars (`--tree-row-*` <!-- req:styling-engine-0209 -->
  height/font/radius/gap/padding + `--tree-guide-color/-width/-offset`,
  consumed by `[data-tree-row]`; VS Code ships 22px square rows +
  guide stroke as data)
- [x] Section header height/transform vars shared with sidebar <!-- req:styling-engine-0210 -->
  header (`--sidebar-section-header-height/-font-size/-font-weight/
  -transform/-letter-spacing`, type vars chain to the sidebar-header
  vars with stock fallbacks, height defaults to the density row)
- [x] Sidebar footer height + account control size vars <!-- req:styling-engine-0211 -->
  (`--sidebar-footer-height` §B; `--account-control-height/-gap`,
  `--account-avatar-size/-radius/-font-size`,
  `--account-name/-detail-font-size`, `--account-chevron-size`,
  `--account-bar-avatar-size/-radius/-font-size`, Shell group,
  stock = former utility classes, collapsed rail geometry still
  wins; macOS/ChatGPT ship circular avatar, VS Code tighter row as
  data)
- [x] Collapsed rail button size var <!-- req:styling-engine-0212 -->
  (`--collapsed-rail-button-size`, default
  `max(var(--chrome-element-height), 24px)`; rail width/avatar inset
  derive from it as before)

## N. Navigation rail: dock / taskbar / activity bar <!-- req:styling-engine-0213 -->

- [x] Placement enum: sidebar, activity side/top/bottom, <!-- req:styling-engine-0214 -->
  floating dock, hidden — one component family, no taskbar/dock
  special cases (dock-edge retired)
- [x] Activity bar geometry/colours/badge/border/padding vars <!-- req:styling-engine-0215 -->
- [x] Horizontal bar height/icon vars, align start/centre, start <!-- req:styling-engine-0216 -->
  button, labels, omnibar-in-bar
- [x] Dock position bottom/left/right/top <!-- req:styling-engine-0217 -->
  (`general.pinnedDockPosition`)
- [x] Dock alignment start/centre/end (`general.pinnedDockAlign`) <!-- req:styling-engine-0218 -->
- [x] Dock edge offset (`general.pinnedDockOffset`, from window <!-- req:styling-engine-0219 -->
  edge only — never stacked on status bar height)
- [x] Dock size 16–128 (`general.pinnedDockSize`) <!-- req:styling-engine-0220 -->
- [x] Dock magnification on/off + scale <!-- req:styling-engine-0221 -->
  (`general.pinnedDockMagnification[Scale]`)
- [x] Dock auto-hide with edge reveal (`general.pinnedDockAutoHide`) <!-- req:styling-engine-0222 -->
- [x] Dock labels (`general.pinnedDockLabels`) <!-- req:styling-engine-0223 -->
- [x] Dock running indicator toggle + size/colour vars <!-- req:styling-engine-0224 -->
- [x] Dock separator + settings button toggle <!-- req:styling-engine-0225 -->
  (`general.pinnedDockShowSettings`)
- [x] Dock material vars: background/foreground/border/width/ <!-- req:styling-engine-0226 -->
  radius/padding/gap/blur/shadow/button-radius/hover/separator
- [x] Dock right-click submenu: position/align/auto-hide/ <!-- req:styling-engine-0227 -->
  magnification/labels
- [x] Drag reorder + context actions on every rail surface <!-- req:styling-engine-0228 -->
- [x] Dock recent/open-apps section + separator placement options <!-- req:styling-engine-0229 -->
  (`general.pinnedDockShowRecents`/`RecentsCount`/`Separator`:
  open unpinned panels in MRU order on dock + horizontal bar,
  separator before-settings/before-recents/both/none; macOS ships
  recents on as layout data)
- [x] Dock minimise-into-icon + open-app bounce (§H) <!-- req:styling-engine-0230 -->
  (`general.pinnedDockMinimizeIntoIcon`: window animates into its
  button on dock/taskbar/activity bar/pinned list, in-place
  fallback; open-app bounce is `general.pinnedDockAttention`)
- [x] Taskbar thumbnail previews / jump lists on hover <!-- req:styling-engine-0231 -->
  (`general.pinnedHoverPreview` off/preview/jump-list/both +
  `general.pinnedHoverDelay`, theme-managed; shared pinned button on
  dock/activity bars/sidebar list shows a PreviewCard with schematic
  thumbnail, open/active state, badge and Open/Focus, Close panel,
  Pin/Unpin jump actions; `--pinned-hover-*` vars; Windows ships
  `both`, macOS ships `preview` as layout data)
- [x] Taskbar labels mode never/always/when-full <!-- req:styling-engine-0232 -->
  (`general.activityBarLabels` select; legacy booleans resolve
  true->always/false->never; when-full hides labels once labelled
  buttons no longer fit the measured bar width; Windows ships
  when-full as layout data)
- [x] Activity bar badge position var; dock badge vars separate <!-- req:styling-engine-0233 -->
  from activity badge (see checked entries below)
- [x] Rail overflow behaviour var (scroll / shrink / overflow menu: <!-- req:styling-engine-0234 -->
  `general.railOverflow` menu mode partitions the pinned tail behind
  a more button on activity bar, taskbar and dock, active panel
  always visible)
- [x] Rail icon container shape (§F) for dock buttons <!-- req:styling-engine-0235 -->
- [x] Auto-hide reveal delay + hide delay settings <!-- req:styling-engine-0236 -->
- [x] Magnification falloff radius var <!-- req:styling-engine-0237 -->
- [x] Activity bar badge position vars (`--activitybar-badge-offset-x/-y`); <!-- req:styling-engine-0238 -->
  dock badge vars separate (`--dock-badge-*`, chaining to shared badge)
- [x] Rail overflow behaviour setting (`general.railOverflow` <!-- req:styling-engine-0239 -->
  scroll/shrink/menu on activity bar, taskbar and dock)
- [x] Magnification falloff radius setting <!-- req:styling-engine-0240 -->
  (`general.pinnedDockMagnificationFalloff`, icon-width multiples)

## O. Tab strip <!-- req:styling-engine-0241 -->

- [x] Tab colours (bg/fg/active/hover/border), active top border <!-- req:styling-engine-0242 -->
  colour/width, dirty indicator
- [x] Tab bar height, control size/icon/gap/radius, pill height, <!-- req:styling-engine-0243 -->
  tab spacing vars
- [x] Tab display enum (icon/text), style enum, plus alignment <!-- req:styling-engine-0244 -->
- [x] Tab min/max width vars (`--tab-min-width`/`--tab-max-width`); labelled <!-- req:styling-engine-0245 -->
  tabs keep the adjustable minimum (default 120px) in fit sizing so short
  titles are not cramped, icon-only tabs stay compact, overflow scrolls
- [x] Tab close button visibility mode (`appearance.tabCloseVisibility` <!-- req:styling-engine-0246 -->
  hover/always/never, theme-managed; VS Code profile = hover)
- [x] Preview-tab italic toggle (`editor.previewTabItalic`, default on, <!-- req:styling-engine-0247 -->
  theme-managed; stamps `html[data-preview-tab-italic]`, off keeps
  preview labels upright)
- [x] Preview-tab label vars (`--tab-preview-font-style/-weight/ <!-- req:styling-engine-0248 -->
  -foreground/-opacity`, stock italic; VS Code ships italic as data)
- [x] Tab separator width/colour vars (`--tab-separator-*`, molded) <!-- req:styling-engine-0249 -->
- [x] Group header (split) styling vars (`--tab-group-header-*` <!-- req:styling-engine-0250 -->
  background/foreground/border/width)

## P. Status bar <!-- req:styling-engine-0251 -->

- [x] Status bar bg/fg/border/height/element-height/align/font <!-- req:styling-engine-0252 -->
  size vars; element set is shell-layout data
- [x] Status item padding/gap vars (`--statusbar-item-padding-x`/`-gap`) <!-- req:styling-engine-0253 -->
- [x] Status item hover/active background vars <!-- req:styling-engine-0254 -->
  (`--statusbar-item-hover/active-background`)
- [x] Remote/attention segment colour vars (`--statusbar-remote-*` / <!-- req:styling-engine-0255 -->
  `--statusbar-attention-*`, `data-status-segment`; VS Code remote blue)

## Q. Omnibar / command palette <!-- req:styling-engine-0256 -->

- [x] Omnibar location enum (titlebar/statusbar/activity-bar/ <!-- req:styling-engine-0257 -->
  floating/hidden), radius/bg/border/chip vars, backdrop
  style/blur/colour/opacity
- [x] Chip inset = spacing token, concentric radius <!-- req:styling-engine-0258 -->
- [x] Omnibar width/min/max vars per location <!-- req:styling-engine-0259 -->
- [x] Palette width/row height/radius/shadow vars <!-- req:styling-engine-0260 -->
- [x] Palette group header + shortcut kbd styling vars <!-- req:styling-engine-0261 -->
- [x] Search field icon size / clear button vars <!-- req:styling-engine-0262 -->

## R. Menus, dialogs, popovers, tooltips, toasts <!-- req:styling-engine-0263 -->

- [x] Context menu fully customisable (config layer, custom <!-- req:styling-engine-0264 -->
  actions); custom tooltips, never native `title=`
- [x] Overlay blur var; popover palette <!-- req:styling-engine-0265 -->
- [x] Menu row height/padding/radius vars (`--menu-row-*` over the <!-- req:styling-engine-0266 -->
  density tokens, `--menu-item-radius` concentric; inset/select
  indicator space is an offset from the padding var)
- [x] Menu separator spacing/colour vars (`--menu-separator-*`) <!-- req:styling-engine-0267 -->
- [x] Dialog width scale + radius + shadow vars <!-- req:styling-engine-0268 -->
  (`--dialog-width-scale`/`--dialog-padding` in the primitive so
  caller `sm:max-w-*` still wins; footer margins track padding)
- [x] Tooltip radius/padding/font vars (`--tooltip-*`) <!-- req:styling-engine-0269 -->
- [x] Toast position/width/radius/duration settings (width/radius/ <!-- req:styling-engine-0270 -->
  shadow/padding/gap/offset vars `--toast-*`;
  `appearance.toastPosition` six placements + `appearance.toastDuration`
  2–30s, both theme-managed, macOS profile ships top-right; top
  placements flip the stack geometry)
- [x] Sheet/drawer width vars (`--sheet-width`/`-shadow`/`-gap`) <!-- req:styling-engine-0271 -->

## S. Controls & forms <!-- req:styling-engine-0272 -->

- [x] Input border colour var; react-colorful everywhere <!-- req:styling-engine-0273 -->
- [x] Button variants padding/radius/font vars (`--button-padding-x`/ <!-- req:styling-engine-0274 -->
  `-gap`/`-font-size`/`-font-weight` on default+lg sizes via
  `data-size`; `--button-radius` §G)
- [x] Input height/padding/radius vars per density (`--input-height` <!-- req:styling-engine-0275 -->
  defaults to the density control height, `--input-padding-x`)
- [x] Toggle/checkbox/radio size + checked colour vars <!-- req:styling-engine-0276 -->
  (`--checkbox-*`, `--switch-*`; no radio primitive exists)
- [x] Slider track/thumb vars (`--slider-track-*`/`-range-*`/`-thumb-*`) <!-- req:styling-engine-0277 -->
- [x] Segmented control styling vars (`--segmented-*` on tabs-list) <!-- req:styling-engine-0278 -->
- [x] Kbd key styling vars (`--kbd-*` in the primitive, so tooltip <!-- req:styling-engine-0279 -->
  kbd overrides keep working)

## T. Editor & terminal <!-- req:styling-engine-0280 -->

- [x] Editor palette incl. syntax (22 vars), Monaco theme derived <!-- req:styling-engine-0281 -->
  from vars, profiles re-theme live
- [x] Terminal palette (20 vars), cursor style/blink settings <!-- req:styling-engine-0282 -->
- [x] Full VS Code token-colour key coverage (see requirements/vscode <!-- req:styling-engine-0283 -->
  §29) mapped onto editor vars (22 new `--editor-*` syntax vars —
  constant/property/parameter/namespace/enum/member/type-parameter/
  builtin/decorator/macro/event/readonly/regexp/escape/unit/invalid/
  heading/link/punctuation/label/selector/modifier — chain defaults
  reproduce stock, Monaco rules name every semantic type, VS Code
  ships Dark/Light Modern hex as data)
- [x] Editor line height / letter spacing vars <!-- req:styling-engine-0284 -->
  (`--editor-line-height` 0 = density preset, positive overrides;
  `--editor-letter-spacing`, `--editor-cursor-width`,
  `--editor-padding-y` defaults to `--main-gap`; all read in
  `useMonacoOptions`, clamped via `parseThemeVarNumber`)
- [x] Gutter width / line-number padding vars <!-- req:styling-engine-0285 -->
  (`--editor-gutter-width` = Monaco `lineDecorationsWidth`,
  `--editor-line-number-min-chars` = `lineNumbersMinChars`)
- [x] Minimap width/opacity vars (`--editor-minimap-max-column` <!-- req:styling-engine-0286 -->
  is the width proxy Monaco exposes, `--editor-minimap-scale`,
  `--editor-minimap-opacity` feeds `minimap.foregroundOpacity`)
- [x] Breadcrumb height/font vars (`--breadcrumb-*` 14 vars: <!-- req:styling-engine-0287 -->
  height/padding/gap/font/size/weight/foreground/active/separator/
  hover/item, Editor group; `EditorBreadcrumbs` consumes via
  `[data-editor-breadcrumbs]`, stock defaults reproduce the slim
  bar, VS Code ships 22px/13px + colours as data both modes)
- [x] Terminal padding vars (`--terminal-padding-x/-y` container <!-- req:styling-engine-0288 -->
  inset, FitAddon accounts for it; `--terminal-line-height`/
  `-letter-spacing`/`-cursor-width` xterm options, live on theme
  change)

## U. Chat surfaces <!-- req:styling-engine-0289 -->

- [x] Chat column width, font size, line height, bubble <!-- req:styling-engine-0290 -->
  bg/radius/padding/max-width, composer bg/border/radius/font/
  shadow, sidebar width/bg, row height/radius/font vars (18)
- [x] User/assistant alignment enum (`chat.messageAlignment` <!-- req:styling-engine-0291 -->
  bubble/full-width/bubbles, theme-managed; assistant bubble
  bg/radius/max-width vars)
- [x] Composer button size/gap vars <!-- req:styling-engine-0292 -->
  (`--chat-composer-button-size/-gap`, inline pill scales 1.125x)
- [x] Code block radius/padding/header vars <!-- req:styling-engine-0293 -->
  (`--chat-code-radius/-padding-x/-padding-y/-header-height`)
- [x] Message spacing var (`--chat-message-spacing`) <!-- req:styling-engine-0294 -->

## V. Panels (generic) <!-- req:styling-engine-0295 -->

- [x] Shared PanelLoading/Error/Empty/SignInRequired states <!-- req:styling-engine-0296 -->
- [x] No secondary headers; tools in global titlebar toolbar <!-- req:styling-engine-0297 -->
- [x] Panel interior padding token (`--panel-padding` + <!-- req:styling-engine-0298 -->
  `--panel-section-gap`, shared panel states; panels adopt on touch)
- [x] Panel sidebar width default var (apps may have own sidebars, <!-- req:styling-engine-0299 -->
  consistent with main; `--panel-sidebar-default-width` plus
  `-min-width`/`-max-width`, stock 0 = each panel's own prop
  default/bounds, a pinned value wins over the prop, a user-dragged
  persisted width wins over both; read live in `PanelSidebar`)
- [x] Empty-state icon size/opacity vars (§F; <!-- req:styling-engine-0300 -->
  `--empty-state-media-size` (chains to the existing
  `-icon-size`; `-opacity` already governed the surface) / `-radius`
  plus `-gap`/`-padding`/`-max-width`, consumed by `ui/empty`)
- [x] Inspector/form section styling vars shared by editor panels <!-- req:styling-engine-0301 -->
  (`--inspector-section-padding`/`-gap`, `-row-gap`,
  `-section-header-*` type/colour, `-label-font-size`,
  `-control-radius`; shared `panelSection`/`panelHeading` + Num/Sel
  rows in illustrator panel-controls, adopted by TypePanel)

## W. Profile & layer system <!-- req:styling-engine-0302 -->

- [x] Profile = folder of JSON layers (layout/colour/ui-icons/ <!-- req:styling-engine-0303 -->
  file-icons/context-menu) + manifest
- [x] Layer stack resolution defaults → stack → user tweaks; <!-- req:styling-engine-0304 -->
  built-ins never mutated; theme-managed keys only
- [x] Settings scoped per profile; first-visit inheritance of <!-- req:styling-engine-0305 -->
  non-managed preferences
- [x] User profiles local + Postgres + disk mirror, zip <!-- req:styling-engine-0306 -->
  import/export, VS Code theme import
- [x] No `if (profile === …)` in shell code (grep gate in <!-- req:styling-engine-0307 -->
  vscode plan)
- [x] Layer diff view: Settings → Profiles “What it changes” <!-- req:styling-engine-0308 -->
  (`ProfileDiffView` over pure `packages/client/src/lib/profile-diff/`): active stack
  or any profile vs schema/extra defaults, per setting with winning
  layer + overridden layers; theme vars/icon mappings/context menu
  diff per subkey, filterable
- [x] Profile export includes dock/rail settings + vars (unit test <!-- req:styling-engine-0309 -->
  round-trips `general.pinnedDock*`/`activityBar*` + theme vars
  through folder export/import and asserts every dock/rail key is
  theme-managed)
- [x] Per-profile keybindings layer (`keybindings.json` layer kind; <!-- req:styling-engine-0310 -->
  `keybindings.overrides` theme-managed, merged + user-diffed per
  command, sanitised on parse, captured by save-current-as-profile;
  keybindings editor reset pins the default over a stack binding)
- [x] Profile inheritance (manifest `extends`; activation stacks the <!-- req:styling-engine-0311 -->
  parent chain first, child overrides per key; cycle/missing/depth
  guarded; Extends picker for user profiles; layer diff + modified
  detection use the expanded stack)

## X. Authoring tools <!-- req:styling-engine-0312 -->

- [x] Theme editor over registered vars, grouped <!-- req:styling-engine-0313 -->
- [x] Shell-layout edit mode (drag elements, hide regions) <!-- req:styling-engine-0314 -->
- [x] Settings panel schema-driven, per-profile banner <!-- req:styling-engine-0315 -->
- [x] Live geometry probe overlay in edit mode (toggle in the shell <!-- req:styling-engine-0316 -->
  edit panel; pure engine `packages/client/src/lib/geometry-probe/` measures sibling
  gaps, region insets, main-card half-gap insets, dock offset and rail
  pitch against the live tokens, draws each junction with its px and
  pass/flex/warn/fail status, fractional origins warn)
- [x] Live geometry probe overlay (spacing measurements) in edit <!-- req:styling-engine-0317 -->
  mode
- [x] Contrast warnings in theme editor (§K) <!-- req:styling-engine-0318 -->
- [x] Var search + "where used" in theme editor (search folds <!-- req:styling-engine-0319 -->
  diacritics and matches editor kind; each row shows consumption
  counts by area from the generated `theme-var-usage-data.ts` index —
  `.dev/scripts/theme-var-usage.ts`, staleness unit test — plus registry
  chaining: vars whose defaults reference it)
- [x] Import macOS/Windows/VS Code theme files into layers <!-- req:styling-engine-0320 -->
  (VS Code colour-theme JSON, Windows `.theme` INI + colorization
  accent, Windows Terminal schemes, iTerm2 `.itermcolors` plist —
  all recognised by content in `profileFromFiles`, landing as
  colour-only user profiles; `packages/client/src/lib/theme-import/`)
- [x] Dock/rail preview in settings (miniature surface): <!-- req:styling-engine-0321 -->
  Appearance/Preferences → Pinned panels renders a live scaled stage from the same
  settings snapshot + `--dock-*`/`--activitybar-*` vars as the shell
  (all placements, hover magnification, caption readout)

## Y. Verification <!-- req:styling-engine-0322 -->

- [x] Verify: parity counts, format, lint, typecheck, build, smoke, <!-- req:styling-engine-0323 -->
  knip, unit + e2e; CI green is the gate, sizes/latency measured and
  reported with no budget/baseline gate
- [x] Frozen acceptance tests + zero-defect gates <!-- req:styling-engine-0324 -->
- [x] Parity counter covers every `.agents/requirements/*.md` + this file <!-- req:styling-engine-0325 -->
  (`.dev/scripts/parity-count.ts` discovers parity files by listing, adds
  this file + UX-IMPROVEMENTS; verify reports each + total)
- [x] Headless screenshot diff per profile vs reference set <!-- req:styling-engine-0326 -->
  (`.dev/scripts/visual-regression.ts` in verify's headless section,
  measure-and-report with exact changed-pixel counts and no pixel
  budget: signed-out shell + every built-in profile seeded via
  profileState, reviewed reference images in
  `.dev/tests/visual/shell-<profile>.png`, `--surface` filter; profile ids
  pinned to resourcepack manifests by unit test). A seeded capture
  waits for the applied-profile stamp (`applySettings` stamps
  `data-active-profile` + `data-profile-applied` on `<html>`, the
  latter from `profileStackApplied`: every enabled stack layer's
  document loaded) naming the seeded profile before screenshotting,
  and fails plainly on timeout — a profile still rendering the
  pre-load default look is never captured as that profile.
  `applySettings` re-resolves as soon as the active stack's own
  documents load (`ensureStackProfiles`), then again after the
  all-built-ins pass; load failures surface via `fireAndForget`
- [x] Geometry assertions: junction spacing equal, dock offset = <!-- req:styling-engine-0327 -->
  setting, rail pitch = button + spacing, all profiles
  (`.dev/scripts/geometry-probe-headless.ts` in verify's headless section:
  every built-in profile seeded signed-out via the anonymous settings
  mirror like visual-regression, `--profile <id>` narrows to one, plus
  the signed-in shell; §X probe engine over live rects, screenshot per
  profile; rail pitch asserts against the surface gap token
  `--dock-gap`/`--activitybar-gap`, dock offset against
  `data-dock-offset` from `general.pinnedDockOffset`; region inset
  measures the chrome wrapper `data-shell-region-chrome` (padding
  owner), not the inner region container; a profile with no
  junction/offset/pitch measurement, or measuring nothing, fails).
  A seeded pass (each profile, plus the dockflow density passes)
  waits for the applied-profile stamp naming its seeded profile
  before measuring and throws plainly on timeout, like visual
  capture — the pre-load default look is never measured as that
  profile
- [x] Grep gate: no hardcoded colour/size literals in shell components outside var defaults (`shellHardcodedColours` and `shellArbitraryPx` at zero in verify; comment/placeholder example copy exempt) <!-- req:styling-engine-0328 -->
- [x] Grep gate: no profile-name branches anywhere in <!-- req:styling-engine-0329 -->
  (`profileIdentityBranches` zero, all comparison
  forms + membership tests; window-controls style enum exempt)

<!-- req:styling-engine-0330 -->

---

## Dock status <!-- req:styling-engine-0331 -->

Implemented: dock position incl. top, alignment, <!-- req:styling-engine-0332 -->
edge offset (fixing the float-too-high stacking on status bar
height), size range 16–128, magnification scale, auto-hide, labels,
running-indicator + settings-button toggles, `--dock-*` material
vars registered in the theme editor, right-click Dock submenu,
macOS profile pinning dock behaviour + material as data. Remaining
dock items are the unchecked §N/§H/§F boxes above.

## Implemented contracts — exact detail <!-- req:styling-engine-0333 -->

The checklist above carries parity state; this section is the exact <!-- req:styling-engine-0334 -->
contract detail behind §F (icon packs), §W (layer diff, inheritance,
keybindings layer) and §X (theme-file import). The three icon-size
tokens are owned by [appearance.md](appearance.md). Status:
implemented in code at the paths named.

### Icon pack format and import (§F) <!-- req:styling-engine-0335 -->

Icon customisation is settings data, theme-managed per profile: <!-- req:styling-engine-0336 -->
`appearance.customIcons` (`[{id, name, svg}]`, sanitised on parse),
`appearance.panelIconMappings` (panel id → icon name /
`brand:<slug>` / `custom:<id>`, optional `{icon, color}`) and
`appearance.fileIconMappings` (extension or filename → same value
shapes; `folder` / `folder-open` keys style every folder,
`folder:<name>` / `folder-open:<name>` one folder name).

Native pack format, version 1 — one JSON file, self-contained (SVGs <!-- req:styling-engine-0337 -->
inline):

<!-- req:styling-engine-0338 -->

```json
{
  "format": "dockflow-icon-pack",
  "version": 1,
  "label": "My pack",
  "icons": [{ "id": "rust-file", "name": "Rust file", "svg": "<svg …>" }],
  "panelMappings": { "files": "custom:rust-file" },
  "fileMappings": {
    "rs": "custom:rust-file",
    "cargo.toml": { "icon": "custom:rust-file", "color": "#dea584" },
    "folder": "custom:folder",
    "folder-open": "custom:folder-open",
    "folder:src": "custom:folder-src",
    "folder-open:src": "custom:folder-src-open"
  }
}
```

- `icons[].id` is slugified (`[a-z0-9-]`) and de-duplicated; every SVG <!-- req:styling-engine-0339 -->
  is sanitised with the existing `sanitizeSvg` and must contain
  `<svg`. Mapping values accept the existing shapes (string or
  `{icon, color}`); keys are lower-cased.
- Import merges into the current profile's settings: imported icons <!-- req:styling-engine-0340 -->
  replace same-id custom icons, imported mappings replace same-key
  mappings, everything else is untouched. Export writes the current
  custom icons + both mapping tables as a pack, so export → import
  round-trips. Import applies through `updateSettingsValues`
  (per-profile, persisted local + Postgres).
- VS Code file icon theme (Seti shape): `iconDefinitions` <!-- req:styling-engine-0341 -->
  (`{id: {iconPath}}`), `fileExtensions`, `fileNames`, `folderNames`,
  `folderNamesExpanded`, `file`, `folder`, `folderExpanded`,
  `rootFolder`, `rootFolderExpanded`; `light` / `highContrast`
  variants are ignored (one mapping table; the base table wins).
  `iconPath` resolves against the selected files by relative path,
  then basename. Extensions map to extension keys, names to filename
  keys, folder names to `folder:<name>` keys,
  `file`/`folder`/`folderExpanded` to the generic keys. `languageIds`
  has no Dockflow key space and is reported as skipped.
- VS Code product icon theme (Codicons shape): `iconDefinitions` <!-- req:styling-engine-0342 -->
  whose ids are product-icon ids. Definitions with an `iconPath`
  resolve as above; definitions with only a `fontCharacter` need the
  theme's font file, which Dockflow does not embed, so they are
  reported as skipped with the reason. Imported product icons whose
  id names a known surface (data table: `files` → files panel,
  `source-control` → git, `extensions` → flow, `debug-alt` → editor,
  `terminal` → terminal, `comment-discussion` → chat, `globe` →
  browser, `database` → data, `key` → keychain,
  `settings-gear`/`gear` → settings, …) also set that panel mapping;
  every imported icon stays available as `custom:<id>` for manual
  mapping.
- Definitions whose SVG file was not selected are skipped and counted <!-- req:styling-engine-0343 -->
  in the import report; the toast states imported icons, mappings and
  skips plainly. The importer is selected together with the SVG files
  it references (multi-file picker; a lone JSON whose definitions
  carry inline paths still imports what it can).
- Pure engine `packages/client/src/lib/icon-pack/` (one function per <!-- req:styling-engine-0344 -->
  file, no DOM): `parse-icon-pack.ts` (detect + parse native pack or
  VS Code theme from `{fileName, text}` inputs into `{label, source,
  icons, panelMappings, fileMappings, skipped[]}`),
  `merge-icon-pack.ts` (replace-by-id/key, junk-tolerant),
  `build-icon-pack.ts` (current settings → native pack document),
  `product-icon-panels.ts` (product-id → panel-id data table).
- Folder resolution order (`FolderTypeIcon` with optional `name`, <!-- req:styling-engine-0345 -->
  `FileTree` passes the folder name): `folder-open:<name>` →
  `folder:<name>` (when open) → `folder-open` → `folder`.
- UI: Settings → Profiles → Icons, **Import icon pack** (multi-file: <!-- req:styling-engine-0346 -->
  `.json` + `.svg`) and **Export icon pack** (downloads the native
  JSON), beside Upload SVG icon; the section copy documents the three
  accepted inputs. Profile folders ship `ui-icons.json` /
  `file-icons.json` layers setting the same keys.

### Layer diff and profile export completeness (§W) <!-- req:styling-engine-0347 -->

- Settings → Profiles "What it changes": the target is the active <!-- req:styling-engine-0348 -->
  stack (default) or any one profile (its manifest layers in stack
  order). The view lists every setting whose resolved value differs
  from the schema/extra defaults — key, default → value, and the
  layer that last set it — with a text filter. Layers that also set
  the key earlier in the stack are named, so overrides inside the
  stack are visible, not just the net result. A target that changes
  nothing says so.
- Merged keys diff per subkey, matching how resolution merges them: <!-- req:styling-engine-0349 -->
  `appearance.themeVars` per mode per variable,
  `appearance.panelIconMappings` / `appearance.fileIconMappings` per
  target, `general.contextMenu` per target plus its custom actions,
  `keybindings.overrides` per command. Every other key diffs as a
  whole value. A key a later layer returns to the default drops out
  of the net diff.
- Pure logic `packages/client/src/lib/profile-diff/build-profile-diff.ts` <!-- req:styling-engine-0350 -->
  (layers in stack order with profile id/kind/label/settings, plus
  the defaults record in; sorted diff entries out; no profile identity
  consulted) and `format-diff-value.ts` (strings bare, everything else
  compact JSON, absent as `—`). Defaults come from theme-stack's
  schema defaults overlaid with its non-schema extra defaults.
- Profile export is the folder shape (`profileFolderFiles` → <!-- req:styling-engine-0351 -->
  `profileFromFiles`). A unit test round-trips a profile carrying dock
  and rail settings (`general.pinnedDock*`, `general.activityBar*`,
  `general.pinnedPlacement`) plus theme vars, and asserts every
  dock/rail key is theme-managed, so a future dock setting cannot
  silently fall out of profiles.

### Profile inheritance and per-profile keybindings layer (§W) <!-- req:styling-engine-0352 -->

- `profile.json` manifest carries optional `extends: "<profileId>"`. <!-- req:styling-engine-0353 -->
  `profileChain(state, id)` resolves root-first (the parent's chain,
  then the profile), cycle-safe (visited set), missing parent stops
  the chain, depth capped at 8; a profile extending itself resolves
  to itself alone.
- `expandedProfileStack(state, id)` is the activation stack: every <!-- req:styling-engine-0354 -->
  chain profile's manifest layers in order, root first, so the child
  overrides the parent per key exactly like stack order. A layer ref
  is included when its document is present, or when the profile is a
  lazy built-in whose documents have not loaded yet
  (`ensureStackProfiles` loads by stack profile id and re-resolves).
  `profileActivationPatch` activates the expanded stack; callers that
  pre-load built-ins load the whole chain first.
- The stack editor shows `extends <label>` on the profile card and an <!-- req:styling-engine-0355 -->
  Extends picker for user profiles (none + every profile except
  itself and its descendants, so the UI cannot create a cycle;
  imported cycles still resolve safely). Changing the parent of the
  active profile re-applies the expanded stack as a stack edit within
  its bucket. "Modified" detection and the layer-diff view use the
  expanded stack, so inherited layers are visible and attributed to
  their own profile. Export/import round-trips `extends` (manifest
  JSON) and the server folder mirror accepts it (zod, same id shape).
- Keybindings layer kind `keybindings` (`keybindings.json` in the <!-- req:styling-engine-0356 -->
  folder), joining layout/color/ui-icons/file-icons/context-menu
  everywhere the kind list drives behaviour: stack editor add-layer
  row, folder import/export, server mirror, save-current-as-profile.
  The layer document sets one key, `keybindings.overrides`
  (`{commandId: binding}`, `''` = unbound), which is theme-managed:
  layers may set it, resolution merges it per command (later layer
  wins per command, like icon mappings), and the user layer diffs per
  command against the stack base — a rebind survives stack edits
  without pinning the profile's other bindings, and deleting a
  profile-bound command from the live record diffs as an explicit
  unbind.
- Parsing sanitises the layer value (string bindings only, bounded <!-- req:styling-engine-0357 -->
  count/length), so an imported profile cannot smuggle arbitrary
  settings through the kind (the managed-key filter also applies).
  Keybindings editor reset against a profile base: resetting a
  command the stack binds pins its default binding (diff wins over
  the layer); resetting everything pins defaults for every stack-bound
  command; commands the stack does not bind reset by deletion.
  Save-current-as-profile captures the live keybinding overrides into
  the new profile's keybindings layer.
- Verification: `.dev/tests/unit/profile-inheritance.test.ts` (chain <!-- req:styling-engine-0358 -->
  order, cycle/missing/depth guards, activation stack parent-first
  with child winning per key, keybindings merge per command, user
  diff rebind + deletion-as-unbind, parse sanitisation, folder
  export/import round-trip with `extends` + `keybindings.json`, diff
  flattening).

### Theme-file import (§X) <!-- req:styling-engine-0359 -->

Every import lands as an ordinary user profile with one `color` layer <!-- req:styling-engine-0360 -->
— no profile special cases, fully editable afterwards in
Settings → Theme, exportable as a profile zip. VS Code colour-theme
JSON imports as a colour-only profile (`vscodeThemeProfile` in
`packages/client/src/lib/theme-stack.ts`).

- Windows `.theme` (INI): `[Theme] DisplayName`, <!-- req:styling-engine-0361 -->
  `[Control Panel\Colors]` classic colour names (`Window`,
  `WindowText`, `Hilight`, `HilightText`, `ActiveTitle`, `TitleText`,
  `Menu`, `MenuText`, `ButtonFace`, `ButtonText`, `GrayText`,
  `Background`, `Scrollbar`, `InactiveTitle`, …) as `R G B` triples,
  and `[VisualStyles] ColorizationColor` (`0xAARRGGBB`) as the accent.
  Dark/light is derived from the `Window` luminance.
- Windows Terminal colour scheme (JSON object with `name`, <!-- req:styling-engine-0362 -->
  `background`, `foreground`, `cursorColor`, `selectionBackground`
  and the 16 ANSI colours `black`…`brightWhite`): maps onto terminal
  vars plus background/foreground/ring.
- iTerm2 `.itermcolors` (macOS, XML plist): `Ansi 0 Color` … <!-- req:styling-engine-0363 -->
  `Ansi 15 Color`, `Background Color`, `Foreground Color`,
  `Cursor Color`, `Selection Color`, `Selected Text Color`,
  `Link Color`, each a dict of `Red/Green/Blue/Alpha Component`
  reals. Same mapping as Windows Terminal.
- Parsers are pure, junk-tolerant, one function per file in <!-- req:styling-engine-0364 -->
  `packages/client/src/lib/theme-import/`; unrecognised or colourless
  input returns `null` and the existing "No profile found" toast
  explains. Only registered theme vars are emitted; values are
  `#rrggbb` (`#rrggbbaa` when alpha < 1).
- `profileFromFiles` tries, in order: profile folder, VS Code theme, <!-- req:styling-engine-0365 -->
  Zed theme family (JSON), Windows Terminal scheme (JSON), Windows
  `.theme`, iTerm2 plist — by content, not filename, so
  zip/folder/single-file all work. Settings → Profiles import button
  accepts `.theme` and `.itermcolors` beside `.zip`/`.json` and names
  all four formats.
