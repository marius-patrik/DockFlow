# Styling engine — interface inventory + shared parameter checklist

Patrik, 2026-12-27: the dock must be as customisable as in any target
replicated system and more; build the complete list of how the
interfaces are built, then from that a shared styling-engine checklist
of every parameter that must exist.

Rules that govern this document:

- **No profile special cases.** Every look below is data (settings +
  theme vars + profile layer JSON) over shared components. Anything a
  replicated system can express that Dockflow cannot becomes a new
  general parameter in Part 2, usable by all profiles.
- **Parameters support all styling.** If a dimension, colour, radius,
  font, icon, spacing, material or motion value is painted anywhere in
  the shell, it is a named parameter (setting or `--var`) registered
  in the theme editor / settings schema — never a hardcoded literal
  in a component.
- **One owner per junction** for spacing: card gap OR chrome padding,
  never both (see AGENTS.md shell-spacing rule).
- Checked boxes name the existing parameter. Unchecked boxes are the
  build queue. Flip a box only when the parameter exists, is
  registered (theme editor or settings.json), is consumed by the
  shared component, and a profile or test exercises it.

Current state at writing: 235 registered theme vars
(`src/lib/theme.ts`), 103 settings (`settings.json`), 7 profiles
(`.data/resourcepacks/{dockflow,macos,windows,windows-xp,vscode,claude,chatgpt}/`, each a
folder of `profile/layout/color/ui-icons/file-icons/context-menu`
JSON layers), shell-layout regions with hidden-region support,
settings scoped per profile.

---

# Part 1 — How the interfaces are built

## 1.0 Shared anatomy (every system below)

All six interfaces decompose into the same primitives; only parameter
values and region visibility differ. This is the argument for one
styling engine:

| Primitive | Instances |
| --- | --- |
| Window chrome | titlebar / menu bar / traffic lights / caption buttons |
| Navigation rail | activity bar, dock, taskbar, sidebar pinned list |
| Sidebar | file tree, chat list, explorer, secondary sidebar |
| Tab strip | editor tabs, browser tabs, document tabs |
| Content card | editor group, chat column, canvas, panel |
| Bottom bar | status bar, taskbar, composer, panel (terminal) |
| Command surface | omnibar / command centre / palette / search field |
| Transient layers | menus, context menus, dialogs, popovers, tooltips, toasts |
| Controls | buttons, inputs, toggles, sliders, segmented controls |
| Text surfaces | editor, terminal, chat transcript, lists/trees |

Each primitive is parameterised by the same axes: **geometry**
(size, position, alignment, inset), **spacing** (padding, gap,
pitch), **material** (background, translucency, blur, border,
shadow), **shape** (radius, border width), **typography** (family,
size, weight, tracking, transform), **iconography** (pack, size,
stroke, colour mode), **states** (hover, active, focus, disabled,
selected, dirty, badge), **motion** (duration, easing, entrance),
**density** and **accessibility** (target size, contrast, reduced
motion/transparency).

## 1.1 Dockflow (native profile)

- **Layout:** merged titlebar (menubar, omnibar, global toolbar,
  window controls), main rounded inset card with Dockview groups,
  sidebar either edge (expanded/collapsed rail), secondary panel +
  secondary sidebar, status bar, pinned-apps surface in one of
  sidebar / activity bar (side/top/bottom) / floating dock / hidden.
- **Geometry:** one spacing token `--shell-spacing` (= `--main-gap`,
  snapped even px, floor 4px); bar height = element height + 1×
  spacing, elements flush to card edge; icon pitch = button + 1×.
- **Material:** unified shell surface (`--shell-*`), main card
  (`--main-*`), popover material for floating layers, backdrop blur
  token `--overlay-blur`.
- **Type:** `--font-sans` / `--font-mono`, integer type scale,
  density scales element heights (never the spacing token).
- **Icons:** Lucide Animated default pack + static pack, Simple Icons
  file/product icons, per-panel/file mappings, custom SVG, tint
  modes, size/stroke settings.
- **Customisation exposed:** profile layer stack (layout / colour /
  ui-icons / file-icons / context-menu), theme editor over all
  registered vars, shell-layout edit mode (drag elements between
  regions, hide regions), settings per profile, keybindings,
  context-menu config, highlight/tab style enums.

## 1.2 macOS (Sonoma/Sequoia/Tahoe)

- **Layout:** menu bar top (Apple menu, app menus, status icons,
  clock; translucent material, 24–28px), traffic lights top-left
  (12px dots, 20px pitch), sidebar with vibrancy material and
  source-list rows, toolbar merged into titlebar, content area,
  floating Dock bottom/left/right (never top), no status bar.
- **Dock:** floating rounded-rect material (translucent, blur ~24px,
  hairline light border, radius ~16–20px at default size), icon size
  slider 16–128px, magnification on/off + max size slider, position
  bottom/left/right, auto-hide, running indicators on/off, animate
  opening apps, minimise effect (genie/scale), minimise into app
  icon, recent apps section, separator before Trash/Downloads
  stacks, right-click menu (Options → Keep in Dock / Open at Login /
  Show in Finder, Dock settings shortcut), drag reorder, drag off to
  remove, badge counts, tooltip labels above icons, bounce on
  attention.
- **Material:** vibrancy (sidebar/menu/popover materials with
  saturation boost), Liquid Glass (Tahoe: refractive edges,
  specular highlight), accent colour system-wide, light/dark/auto,
  reduce transparency / increase contrast accessibility switches.
- **Type:** SF Pro, 13px UI default, semibold sidebar headers,
  uppercase tracking on section labels in some apps.
- **Customisation exposed:** Appearance (light/dark/auto, accent,
  highlight colour), Dock & Menu Bar settings (size, magnification,
  position, auto-hide, indicators, recents, menu bar items),
  sidebar icon size, scroll bar behaviour, window tinting.

## 1.3 Windows 11 (Fluent)

- **Layout:** taskbar bottom (48px, acrylic/mica material, centred
  Start/search/task-view/widgets/pinned/running icons, system tray
  right with clock), titlebar with caption buttons right
  (minimise/maximise/close, 46×32px, close hover red), snap layouts
  on maximise hover, rounded window corners (8px), mica backdrop.
- **Taskbar:** alignment centre/left, auto-hide, badges on/off,
  flashing on attention, labels (never/always/when full — Win11
  23H2+ uncombine), search box/icon/hidden, Task View / Widgets /
  Copilot buttons on/off, system tray icon overflow, corner
  overflow, multiple displays (show on all/main, buttons per
  display), right-click → Taskbar settings, jump lists, thumbnail
  previews on hover, running underline indicator (long = active,
  short = running), drag reorder.
- **Material:** Mica (window backdrop tinted by wallpaper), Acrylic
  (transient surfaces, blur + noise + tint), reveal highlight on
  hover, accent colour, light/dark/custom (separate app/system
  mode), transparency effects toggle.
- **Type:** Segoe UI Variable, 12–14px UI, semibold headers.
- **Customisation exposed:** Personalisation → Colours (mode,
  accent, transparency, titlebar accent), Taskbar (alignment,
  behaviours, items, tray), Start layout, themes (.themepack),
  snap settings, accessibility contrast themes.

## 1.3b Windows XP (Luna)

- **Layout:** blue gradient taskbar bottom (34px, green labelled
  Start pill left, labelled task buttons, tray/clock right), blue
  gradient title bar with bold white title and caption buttons
  right (21px, blue minimise/maximise, red close), beige
  `#ece9d8` surfaces, status bar hidden (taskbar carries it).
- **Type:** Tahoma 13px UI, Lucida Console mono. Sound cues on.
- **Customisation exposed:** Start button surface/label via
  `--activitybar-start-*` theme vars (general, any profile).

## 1.4 VS Code (Dark Modern)

- **Layout:** title bar (command centre search, layout controls,
  window controls; customisable), activity bar (left/right/top/
  bottom/hidden, 48px, 24px Codicons, active 2px edge border,
  badges), primary sidebar (300px default, view headers 11px
  uppercase, sections Open Editors/Outline/Timeline), editor groups
  with 35px tab bar (rounded pill tabs, dirty
  dot, preview italic), panel bottom (terminal/problems/output),
  secondary sidebar, status bar 22px (Dark Modern `#181818`, 12px), minimap, breadcrumbs.
- **Material:** flat opaque surfaces, 1px borders `#2b2b2b`, no
  blur/shadow except menus/popovers, focus border accent `#0078d4`.
- **Type:** Segoe WPC/Segoe UI 13px UI, Consolas/Cascadia mono,
  editor 14px.
- **Customisation exposed:** workbench colour customisations
  (~800 colour keys), token colours, icon themes (product + file),
  `workbench.activityBar.location`, `window.titleBarStyle`,
  `workbench.statusBar.visible`, layout controls, Customize Layout
  menu, profiles (settings/keybindings/snippets/extensions per
  profile), `window.zoomLevel`, density via font sizes, custom CSS
  only via extensions. Full inventory: `.agents/notes/parity/vscode.md`.

## 1.5 Claude (claude.ai / desktop)

- **Layout:** left sidebar (new chat, search, recents list, account
  footer; collapsible to icon rail), centred chat column
  (~768px max), composer card bottom of column (rounded, border,
  attach/model/tools inside), minimal top bar (model picker, share),
  artifact side panel right.
- **Material:** warm off-white / dark warm grey surfaces, subtle
  borders, soft shadows on composer, serif display accents
  (Tiempos-like) for headings, coral accent `#d97757`.
- **Type:** sans UI ~15–16px, serif for assistant prose headings,
  generous line height.
- **Customisation exposed:** light/dark/system, accent (limited),
  sidebar collapse, chat width is fixed; almost everything else is
  brand-fixed — the profile must still express it as parameters.

## 1.6 ChatGPT

- **Layout:** left sidebar (new chat, search, library, GPTs,
  recents grouped by date, account footer; collapsible), top bar
  (model picker left, share/temporary right), centred column
  (~768px), composer pill/card with attach/tools/voice/send inside,
  user bubbles right-aligned grey, assistant prose full-width.
- **Material:** neutral grey surfaces (`#212121` dark / white
  light), sidebar slightly darker, hairline borders, large radii
  (composer ~24–28px, bubbles ~20px), minimal shadow.
- **Type:** Söhne-like sans 16px, 1.75 line height prose.
- **Customisation exposed:** light/dark/system, accent colour
  (newer), sidebar collapse, voice/personality settings; layout is
  brand-fixed.

## 1.7 Dock / taskbar / activity bar — parameter comparison

The three navigation rails are one primitive with different
parameter values. Every row must be a Dockflow parameter:

| Parameter | macOS Dock | Win11 taskbar | VS Code activity bar | Dockflow |
| --- | --- | --- | --- | --- |
| Placement | bottom/left/right, floating | bottom (edge-flush) | left/right/top/bottom/hidden | sidebar/activity side/top/bottom/floating/hidden |
| Top placement | no | no (registry only) | yes | **yes (dock + activity)** |
| Alignment along edge | centre (fixed) | centre/left | start (fixed) | start/centre/end |
| Edge offset | ~5px float | 0 flush | 0 flush | `general.pinnedDockOffset` |
| Icon/button size | 16–128 slider | fixed 48 bar, small mode | 48 bar / 24 icon | dock 16–128, activity vars |
| Magnification | on/off + max size | no | no | on/off + scale 1–2.5 |
| Auto-hide | yes | yes | hide only | dock auto-hide; activity hidden placement |
| Labels | tooltip only | never/always/full | tooltip only | labels toggle + tooltips |
| Running indicator | dot on/off | underline long/short | active border + badge | dot toggle + badge + highlight style |
| Badges | count | count/flash | count | count (git changes) |
| Separator / sections | recents + Trash | tray section | account/settings bottom | separator + settings toggle |
| Start/search in bar | no | Start + search box | command centre in titlebar | start button + omnibar in activity bar |
| Material | translucent blur, hairline, radius | acrylic, top border | flat, 1px border | `--dock-*` / `--activitybar-*` vars |
| Drag reorder | yes | yes | yes | yes, all surfaces |
| Right-click options | position/hide/magnify | taskbar settings | hide/move views | Dock submenu (position/align/hide/magnify/labels) |
| Minimize/open animation | genie/scale, bounce | thumbnail preview | none | motion tokens; bounce/preview in checklist |
| Multi-display | per-display dock | per-display taskbar | n/a | n/a (single window) |


---

# Part 2 — Shared styling engine checklist

## A. Token foundations

- [x] Colour tokens are CSS vars registered in `src/lib/theme.ts`
  (235 vars) and editable in the theme editor
- [x] Every var has dark + light values
- [x] Vars chain (`--dock-background: var(--popover)`) so palette
  changes propagate
- [x] Length vars carry min/max/step for editor sliders
- [x] Text vars get structured editors instead of free text
  (`ThemeVarStructuredEditor` over pure `src/lib/theme-var-editor/`:
  shadow layers, font-stack list with preview, keyword enums
  (transform/border-style/align/display/weight), easing presets +
  control points, filter amount, OpenType feature toggles, length
  expressions (number+unit / var reference / calc multiplier /
  keyword); Raw toggle keeps every CSS value expressible)
- [x] Registry/CSS drift gate in verify (`scripts/theme-drift.ts`):
  generated defaults checked against the registry, hand-written
  registered defaults in unconditional `index.css` blocks fail,
  Tailwind `@theme` namespace values must mirror registry defaults,
  profile-layer vars must be registered; baseline
  `theme-drift-baseline.yaml` is empty and may only shrink
- [x] CSS defaults generated from the registry
  (`scripts/generate-theme-css.ts`, `bun run theme:css` →
  `src/theme-defaults.generated.css`: `:root` = every dark default,
  `.light` = light diffs; imported by `index.css`, which keeps only
  derived/unregistered vars and conditional mode bundles — density,
  material, tab style, colour vision — on top; freshness +
  no-hand-duplicate gated by `theme-drift.ts`, mechanism pinned by
  `tests/unit/theme-css-generation.test.ts`), no unregistered `--*`
  consumed in shell CSS, no registered var unconsumed — both halves
  gated 2026-12-28 (`theme-drift.ts`: consumed-but-unregistered-and-
  undefined vars fail, runtime/vendor `--available-*`/`--toast-*` exempt,
  `--omnibar-backdrop(-filter)` + `--window-overview-minimap-*` registered
  with CSS defaults, `--tree-depth` set per tree row; registered var with
  no `var()`/Tailwind/quoted consumption in src/ fails, reasoned allowlist
  for density-tab/material-noise/diff-import/titlebar+statusbar-height/
  density-pad; dead account-menu-width, setup-checklist-gap,
  window-control cluster padding and diff gutter vars wired)
- [x] Token aliases/deprecation path for renamed vars in saved
  profiles: `THEME_VAR_ALIASES` (`src/lib/theme-var-aliases.ts`) +
  `migrateThemeVars` on read (saved overrides in
  `parseThemeOverrides`, profile layers in stack merge; current name
  wins, alias dropped, `var(--old)` references rewritten, storage
  self-heals on next save). First renames landed:
  `--window-control-{foreground,hover-background,size}` →
  `--window-control-{glyph-foreground,button-hover-background,disc-size}`,
  legacy registry/CSS/profile entries removed
- [x] Contrast pairs declared per token pair; editor warns below
  WCAG AA (`src/lib/contrast/`, §K)
- [x] Colour format freedom: hex/rgb/hsl/oklch/oklab/lab/lch/color()/
  named colours/color-mix (recursive, 7 mix spaces) accepted everywhere
  a colour var is consumed — `parseCssColor` resolves them for canvas
  consumers (Monaco/xterm/picker), `isCssColor` is the one validator
  for settings/theme values (var()/relative/system colours pass as
  browser-resolved)
- [x] Alpha is part of the colour value, never a separate opacity
  hack in components (hex alpha digits, `/ alpha`, mix alpha scaling;
  picker emits #rrggbbaa, `withAlpha` rewrites the value itself)
- [x] Contrast pairs declared per token pair (`src/lib/contrast/`:
  every `*-foreground` on its surface, AA 4.5:1, soft tiers + ring
  3:1); theme editor warns below WCAG AA (see §K)
- [x] Colour format freedom: hex/oklch/lab/color-mix accepted
  everywhere a colour var is consumed
- [x] Colour format freedom: hex/rgb/hsl/oklch/oklab/lab/lch/
  color()/color-mix() (srgb, srgb-linear, oklab, oklch interpolation,
  premultiplied alpha, percentage normalisation) and the 148 named
  colours all parse in `parseCssColor`, so canvas consumers (Monaco,
  xterm, Mermaid) accept every format CSS does

## B. Layout regions & geometry

- [x] Region visibility: titlebar/statusbar/sidebar hidden via
  shell-layout `hiddenRegions`, edit mode still shows them
- [x] Sidebar side left/right (`appearance.sidebarPosition`),
  width, collapsed rail width (`--sidebar-width-icon`)
- [x] Secondary panel on/off + location + toggle location
- [x] Secondary sidebar on/off + side + width + toggle location
- [x] Titlebar/statusbar placement full vs inset
- [x] Main card inset (`--main-inset`), radius (`--main-radius`),
  corners enum (`appearance.mainCorners`)
- [x] Floating window radius (`--floating-radius`) + corners enum
- [x] Bar heights: `--chrome-titlebar-height`,
  `--chrome-statusbar-height`, element heights per bar
- [x] Pinned placement enum incl. hidden; activity bar side
- [x] Panel sidebar resize handles: shared `PanelSidebar`
  (drag/arrow keys/double-click reset), per-panel persisted width
  (`general.panelSidebarWidths`), handle vars
  `--panel-sidebar-handle-*`; adopted by 3D/PCB/Music/CAD/Browser/
  Document/PDF/Slide sidebars, remaining fixed sidebars migrate on touch
- [x] Region resize handles with per-region min/max width vars
  (`--sidebar-min/max-width` read by ui/sidebar,
  `--secondary-panel-min/max-size` = Dockview edge minimum/maximum,
  max 0 = unbounded; panel sidebars above)
- [x] Sidebar header/footer heights as vars
  (`--sidebar-header-height` + `--sidebar-footer-height` min-height,
  defaults to the chrome element height)
- [x] Panel (bottom) default height + min/max vars
  (`--secondary-panel-default-height/-width`,
  `--secondary-sidebar-default-width`, min/max above; layout.ts reads
  them live via `computedThemeVar`, stock fallbacks 240/320/280/96)
- [x] Split sash width / hover width / colour vars
  (`--sash-line-width` painted line, `--sash-hit-extent` grab area,
  `--sash-color`/`--sash-hover-color` feeding Dockview's sash vars)
- [x] Window edge resize zone + snap distance (Tauri shell):
  `--window-resize-zone` / `--window-snap-distance` theme vars,
  eight native edge handles start the OS resize drag, moves snap
  to monitor edges (`WindowEdgeResizeHandles`, pure geometry in
  `window-resize-direction` / `snap-window-rect`, unit-tested)
- [x] Zoom level setting scaling all geometry (VS Code
  `window.zoomLevel` equivalent): general theme-managed
  `appearance.uiScale` 50–200% slider, CSS `zoom` on the root
  scales px + rem independent of browser zoom, step ladder
  50/67/75/80/90/100/110/125/150/175/200 on
  `view.zoom-in/out/reset` (`mod+alt+=/-/0`); resolver clamp and
  slider bounds pinned equal by unit test;
  `.agents/notes/plans/styling-zoom-level.md`)
- [x] Per-region density override (compact sidebar, comfortable
  content): `appearance.densitySidebar/Titlebar/Statusbar/Main`
  (inherit/compact/comfortable/spacious, theme-managed) stamp
  `html[data-density-region-*]`; CSS rewrites the full `--density-*`
  bundle scoped to the region container (main = `.dockflow-main-card`)
  after the per-surface blocks, so a region wins inside itself only;
  bar heights stay global; `.agents/notes/plans/styling-region-density.md`)

## C. Spacing system

- [x] Single token `--shell-spacing` = `--main-gap`, snapped even
  px, 4px floor
- [x] One owner per junction (gap OR padding, never both)
- [x] Icon pitch = button + 1× spacing on every chrome surface
- [x] Tab spacing documented multiple (`--tab-spacing` 1.5×)
- [x] Spacing scale tokens for panel interiors (4/8/12/16/24)
  derived from the one token, used by all panels
- [x] List/tree row height + indent vars per density
  (`--tree-row-height` chains `--density-row-height`, compact 0.75x;
  indent is the theme-managed `workbench.treeIndent` setting)
- [x] Form control padding/gap vars (`--input-padding-y`,
  `--textarea-padding-x/-y`, `--select-padding-x/-y` chaining input
  padding, `--form-field/-group/-set/-content-gap`; consumed by
  data-slot rules, VS Code ships tighter geometry as data)
- [x] Spacing scale tokens for panel interiors (`--space-xs/sm/md/
  lg/xl/2xl` = 1/2/3/4/6/8x `--shell-spacing`, Spacing group)
- [x] List/tree row height + indent vars (`--list-row-height[-sm/-lg]`
  chain to density rows, `--list-row-padding-x/-gap`, `--tree-indent/
  -inset/-guide-width/-guide-color` on sidebar sub-menus)
- [x] Form gap vars (`--form-field/-group/-section-gap` on field
  slots; control padding vars are §S)
- [x] Geometry probe asserting equal junction spacing headlessly
  (`scripts/geometry-probe-headless.ts`: e2e sign-in, live rect
  collection, shared §X engine, exit 1 on fail; per-profile runs
  remain §Y)

## D. Colour & material

- [x] Core palette (26 vars: background…scrollbar)
- [x] Shell palette (sidebar/shell/main/titlebar/statusbar)
- [x] Accent colour setting + highlight colour var
- [x] Overlay blur var; omnibar backdrop style/blur/colour/opacity
- [x] Dock material vars (`--dock-background/border/blur/shadow`)
- [x] Activity bar colours incl. inactive fg, active border, badge
- [x] Material presets as data: `appearance.material`
  flat/acrylic/mica/vibrancy/liquid-glass = bundles of `--material-*`
  vars (blur/saturation/tint/noise/edge highlight, theme-editor group
  Material); explicit var values win over the preset
- [x] Backdrop saturation var `--material-saturation` (dock + material surfaces)
- [x] Noise/grain var `--material-noise-opacity` (acrylic preset)
- [x] Specular edge highlight var `--material-edge-highlight` (liquid-glass preset)
- [x] Window backdrop tint follows accent/wallpaper (mica):
  `--window-backdrop-tint/-strength/-image/-size/-position` layers on
  the app root; mica preset tints from `--dockflow-accent`, Windows
  profile ships mica as data
- [x] Reduce-transparency switch `appearance.reduceTransparency` + OS `prefers-reduced-transparency`, collapses materials to opaque
- [x] Increase-contrast switch `appearance.increaseContrast` + OS `prefers-contrast: more`
- [x] Forced-colours (Windows HC) mapping to Canvas/Highlight/LinkText system colours

## E. Typography

- [x] `--font-sans`, `--font-mono` vars; UI font size setting
- [x] Sidebar header size/weight/transform/letter-spacing vars
- [x] Status bar font size var; chat font size/line height vars
- [x] Editor/terminal font size settings
- [x] Type scale tokens `--text-xs…--text-4xl`, `--text-display` vars (Typography group, theme editor)
- [x] Font weight tokens `--font-weight-normal/medium/semibold/bold`
- [x] Line-height tokens `--leading-ui/prose/code/list`
- [x] Letter-spacing tokens `--tracking-tighter…widest` + role `--tracking-header/label/body`
- [x] Serif/display font vars `--font-serif`, `--font-display`
- [x] Font feature settings var `--font-feature-settings` on body
- [x] Per-surface font vars `--font-sidebar/--font-tabs/--font-statusbar`
- [x] Text truncation/fade width var for tab/list labels

## F. Iconography

- [x] UI icon packs (animated/static), file icon packs
- [x] Per-panel + per-file icon mappings, custom SVG icons
- [x] Icon size + stroke width settings; colour mode + tint; `--icon-size` (+xs/sm/lg/xl steps) drives every lucide/animated icon at its size-* ratio, `appearance.iconSize` feeds it
- [x] Animate-icons toggle, reduced-motion respect
- [x] Activity/dock icon size vars
- [x] Icon pack format documented + importable (native
  `dockflow-icon-pack` v1 JSON with inline SVGs + panel/file/folder
  mappings, export round-trips; VS Code file icon themes (Seti shape:
  extensions/names/folder names/generic) and product icon themes
  (Codicons shape: panel aliases as data) import with their SVG files
  selected alongside, font-glyph definitions reported skipped;
  `src/lib/icon-pack/`, contract `.agents/notes/plans/styling-icon-pack.md`,
  Settings → Profiles → Icons import/export)
- [x] Icon container shape var (squircle/circle/square, macOS
  app-icon mask) for dock buttons
- [x] Icon shadow var (dock icons)
- [x] Badge position/size/font vars shared by all rails
- [x] Empty-state illustration size/opacity vars

## G. Shape, border, shadow

- [x] `--radius`, `--border-width`, `--ring-width` vars
- [x] Per-surface radius: main, floating, tab, omnibar, chip,
  dock, dock button, chat bubble/composer/row
- [x] Shadow scale `--shadow-sm/md/lg`; dock + composer shadow vars
- [x] Focus ring: one 2px `var(--ring)` everywhere
- [x] Radius scale tokens `--radius-sm/md/lg/xl/2xl/full` derived from
  `--radius`, each registered + independently overridable;
  Tailwind `rounded-*` resolves through them
- [x] Border style vars `--border-style` (controls) +
  `--transient-border-style` (menus/dialogs/popovers)
- [x] `--menu/dialog/popover-radius` + `--menu/dialog/popover-shadow`
  vars, consumed centrally by data-slot in index.css
- [x] `--button-radius` / `--input-radius` independent of `--radius`
  (default to `--radius-lg`)
- [x] Concentric-radius rule encoded: `--menu-item-radius` =
  `max(0px, --menu-radius − --menu-padding)`, computed not hand-set;
  dialog footer follows `--dialog-radius`
- [x] Radius scale tokens (sm/md/lg/xl/full) derived from `--radius`
- [x] Border style var (solid/dashed) per surface class
- [x] Menu/dialog/popover radius + shadow vars (currently shared)
- [x] Button/input radius vars independent of `--radius`
- [x] Concentric-radius rule encoded: inner radius = outer −
  inset, computed not hand-set (`--menu-item-radius`,
  `--dock-button-radius` = dock radius − dock padding,
  `--omnibar-chip-radius` = pill radius − shell spacing, all
  floored at 0; explicit profile/editor values win;
  `.agents/notes/plans/styling-concentric-radius.md`)

## H. Motion

- [x] `--motion-*` duration/easing tokens registered as theme vars
  (fast/base/slow/sidebar/dock/skeleton + standard/emphasized/spring/
  dock easings); motion setting system/full/reduced/off; OS
  reduced-motion collapses durations and always wins over vars
- [x] Panel switches instant; colour/opacity/transform transitions
- [x] Entrance/exit animation per transient layer as token choice
  (`appearance.menuMotion/dialogMotion/toastMotion` fade-zoom/fade/
  slide/none, theme-managed, stamped html data attrs; keyframes in
  index.css over `--motion-enter-scale/-offset`; dock reveal keeps
  `--motion-duration-dock`/`--motion-ease-dock`)
- [x] Dock easing var (`--motion-ease-dock`); neighbour falloff curve open
- [x] Dock bounce/attention animation + setting
  (`general.pinnedDockAttention` none/bounce/pulse on launch from the
  floating dock, `--motion-duration-attention`/`--dock-attention-height`
  vars; macOS profile ships bounce as data)
- [x] Minimize effect choice (genie/scale/none) for windows
  (`appearance.windowMinimizeEffect`, theme-managed, tiled + floating,
  restore plays it in reverse; `--motion-duration-minimize`/
  `--window-minimize-scale`/`--window-minimize-genie-skew` vars,
  reduced motion wins; macOS ships genie, Windows scale, VS Code
  none as data; `.agents/notes/plans/styling-minimize-effect.md`)
- [x] Sidebar slide duration var (`--motion-duration-sidebar`)
- [x] Skeleton pulse speed var (`--motion-skeleton-duration`)
- [x] Cursor style/blink settings (`editor.cursorStyle` six Monaco
  shapes + `editor.cursorBlinking` smooth/blink/phase/expand/solid,
  reduced motion forces solid; terminal `terminal.cursorStyle` +
  `terminal.cursorBlink`; neither Monaco nor xterm exposes a blink
  rate, so rate stays engine-owned)

## I. States & interaction styling

- [x] Highlight style enum (active indication) consistent UI-wide
  + highlight colour/fill/width/glow vars
- [x] Tab style = shape only, separate from highlight
- [x] Hover/active surfaces via shell-accent vars
- [x] Disabled opacity var
- [x] Selection colour var; editor/terminal selection vars
- [x] Pressed scale var `--pressed-scale` (button :active)
- [x] Drag ghost `--drag-ghost-opacity` + drop indicator `--drop-indicator-*` vars
- [x] Drop-target highlight style enum (`appearance.dropTargetStyle`
  outline/fill/outline-fill/dashed, theme-managed, stamped
  `html[data-drop-target-style]`; governs `[data-drop-indicator]` and
  Dockview's drag-over overlay via `--drop-indicator-*` vars)
- [x] Dirty indicator shape/colour vars (`--tab-dirty-indicator`
  colour + `--dirty-indicator-size/-radius/-rotation`: radius 0 =
  square, 999px = circle, rotation 45deg = diamond; consumed by the
  tab dot and any `[data-dirty-dot]`)
- [x] Error/warning/info/success surface vars
  (`--status-{error,warning,info,success}-background/-foreground/
  -border`, States theme group, tinted mixes of the core colours;
  consumed by alert variants, typed toasts and the offline banner)
- [x] Link `--link-color/--link-hover-color/--link-underline-offset` vars
- [x] Scrollbar `--scrollbar-width/--scrollbar-hover-width/--scrollbar-thumb-radius` vars

## J. Density & sizing

- [x] Density enum as preset bundle over registered `--density-*`
  theme vars (26 inputs; explicit var wins over preset), scaling
  element heights, never spacing token
- [x] Chrome element height with 24px target floor
- [x] Density per surface class (chrome, lists, forms, chat)
- [x] Minimum target size var enforced in geometry probe
  (`--min-target-size` stock 24px floors chrome element height,
  collapsed rail and the global button minimum; probe emits
  `target-size` fail measurements for bar elements / pinned buttons
  below the live token, overlay readout shows it; VS Code ships
  22px as data for its status bar; `.agents/notes/plans/styling-min-target.md`)
- [x] Touch mode: larger targets + spacing multiplier
- [x] Density per surface class (`appearance.densityChrome/Lists/
  Forms/Chat`, inherit = global; theme-managed, stamped
  `html[data-density-*]`; CSS surface blocks after the global bundle
  rewrite only that class's var subset — chrome writes
  `--chrome-control-height`, forms the control vars, so neither leaks
  into the other)
- [x] Touch mode (`appearance.touchMode`, theme-managed): 44px
  `--min-target-size` + `--touch-spacing-multiplier` 1.5 on the one
  shell gap, so every junction grows equally; explicit var values win

## K. Accessibility parameters

- [x] Focus ring token + global `:focus-visible`
- [x] Reduced motion (setting + OS)
- [x] Contrast checker over registered colour pairs in theme
  editor (summary + per-row badge, click-to-search) + verify report
  (`scripts/contrast-audit.ts` on the same `src/lib/contrast/`
  engine, output unchanged by the refactor)
- [x] Reduce transparency / increase contrast switches (§D)
- [x] Colour-blind safe accent presets (`appearance.accentPreset`:
  Okabe-Ito blue/sky/green/orange/vermillion/purple, theme-managed;
  a preset wins over the custom `appearance.accentColor`)
- [x] Font size floor + text scaling independent of zoom
  (`appearance.fontSize` text scaling, `appearance.fontSizeFloor`
  minimum raised over it, both independent of `appearance.uiScale`
  whole-interface zoom; theme-managed, stamped `data-font-size`)
- [x] Tooltip delay + enable settings + `--tooltip-max-width` var

## L. Titlebar / menu bar / window controls

- [x] Titlebar bg/fg/border/height/element-height/align vars
- [x] Window controls: one renderer, macos/windows/custom presets
  over the `--window-control-*` parameter set (button box, disc,
  glyph, order, hover/disabled), functional actions
- [x] Menubar as shell element; toolbar-actions element
- [x] Menu bar item padding/font vars (`--menubar-item-padding-x`
  defaults to 1.5x shell spacing, `--menubar-gap`,
  `--menubar-item-font-size/-weight/-radius/-hover-background`;
  status-bar menubar keeps `--statusbar-item-padding-x`)
- [x] Traffic-light glyph colour/size/opacity/stroke + hover vars
- [x] Caption button width/height/radius vars (Windows preset 46px × full height)
- [x] Title text alignment/font vars (`window-title` shell element
  over the `window.title` template / active panel; `--window-title-*`
  align/font/size/weight/colour/spacing/transform/max-width/opacity;
  macOS profile centres and Windows left-aligns as data)
- [x] Layout-controls cluster styling vars
  (`--layout-controls-size/-icon-size/-radius`; in title/status bars
  the button box follows `--chrome-element-height` per the spacing
  contract, the size var governs sidebar/standalone placement)
- [x] Command-centre (centred omnibar) width/radius vars
  (`--omnibar-width-header/-min-width/-max-width` §Q + omnibar
  radius var)

## M. Sidebar

- [x] Sidebar palette (bg/fg/accent/border/ring), border width
- [x] Header height/font/icon-display vars
- [x] Section switcher (Explorer/Source Control/Repository/
  Outline/Search) as general component
- [x] Sidebar material var separate from shell (vibrancy)
  (`--sidebar-material-tint/-blur/-saturation` on the sidebar region,
  blur/saturation chain to the shell material vars, tint transparent =
  stock; reduce-transparency collapses them like the shell material)
- [x] Tree row height/indent/guide-line vars (`--tree-row-height`
  chains to the density row, `--tree-indent` 14px drives file-tree
  padding, `--tree-guide-color/-width` paint one guide per level over
  the indent area; guide colour transparent = stock)
- [x] Sidebar material vars separate from shell (vibrancy):
  `--sidebar-material-background/-blur/-saturation` on the sidebar
  region container, stock transparent; macOS profile ships vibrancy +
  sidebar material as data; reduce-transparency collapses it
- [x] Tree row height/indent/guide-line vars
- [x] Tree row height/indent/guide-line vars (`--tree-row-*`
  height/font/radius/gap/padding + `--tree-guide-color/-width/-offset`,
  consumed by `[data-tree-row]`; VS Code ships 22px square rows +
  guide stroke as data)
- [x] Section header height/transform vars shared with sidebar
  header (`--sidebar-section-header-height/-font-size/-font-weight/
  -transform/-letter-spacing`, type vars chain to the sidebar-header
  vars with stock fallbacks, height defaults to the density row)
- [x] Sidebar footer height + account control size vars
  (`--sidebar-footer-height` §B; `--account-control-height/-gap`,
  `--account-avatar-size/-radius/-font-size`,
  `--account-name/-detail-font-size`, `--account-chevron-size`,
  `--account-bar-avatar-size/-radius/-font-size`, Shell group,
  stock = former utility classes, collapsed rail geometry still
  wins; macOS/ChatGPT ship circular avatar, VS Code tighter row as
  data; `.agents/notes/plans/styling-account-control.md`)
- [x] Sidebar footer height + account control size vars (footer
  height §B; `--account-avatar-size` 2rem + `--account-avatar-radius`
  chain to `--radius-lg` size the sidebar-footer avatar; the rail
  avatar keeps deriving from the rail button + spacing contract)
- [x] Collapsed rail button size var
  (`--collapsed-rail-button-size`, default
  `max(var(--chrome-element-height), 24px)`; rail width/avatar inset
  derive from it as before)
- [x] Tree row height/indent/guide-line vars (§C `--list-row-*` /
  `--tree-*`, consumed by sidebar sub-menu)
- [x] Collapsed rail button size var (derived from element height
  today)

## N. Navigation rail: dock / taskbar / activity bar

- [x] Placement enum: sidebar, activity side/top/bottom,
  floating dock, hidden — one component family, no taskbar/dock
  special cases (dock-edge retired)
- [x] Activity bar geometry/colours/badge/border/padding vars
- [x] Horizontal bar height/icon vars, align start/centre, start
  button, labels, omnibar-in-bar
- [x] Dock position bottom/left/right/top
  (`general.pinnedDockPosition`)
- [x] Dock alignment start/centre/end (`general.pinnedDockAlign`)
- [x] Dock edge offset (`general.pinnedDockOffset`, from window
  edge only — never stacked on status bar height)
- [x] Dock size 16–128 (`general.pinnedDockSize`)
- [x] Dock magnification on/off + scale
  (`general.pinnedDockMagnification[Scale]`)
- [x] Dock auto-hide with edge reveal (`general.pinnedDockAutoHide`)
- [x] Dock labels (`general.pinnedDockLabels`)
- [x] Dock running indicator toggle + size/colour vars
- [x] Dock separator + settings button toggle
  (`general.pinnedDockShowSettings`)
- [x] Dock material vars: background/foreground/border/width/
  radius/padding/gap/blur/shadow/button-radius/hover/separator
- [x] Dock right-click submenu: position/align/auto-hide/
  magnification/labels
- [x] Drag reorder + context actions on every rail surface
- [x] Dock recent/open-apps section + separator placement options
  (`general.pinnedDockShowRecents`/`RecentsCount`/`Separator`:
  open unpinned panels in MRU order on dock + horizontal bar,
  separator before-settings/before-recents/both/none; macOS ships
  recents on as layout data; `.agents/notes/plans/styling-dock-recents.md`)
- [x] Dock minimise-into-icon + open-app bounce (§H)
  (`general.pinnedDockMinimizeIntoIcon`: window animates into its
  button on dock/taskbar/activity bar/pinned list, in-place
  fallback; open-app bounce is `general.pinnedDockAttention`)
- [x] Taskbar thumbnail previews / jump lists on hover
  (`general.pinnedHoverPreview` off/preview/jump-list/both +
  `general.pinnedHoverDelay`, theme-managed; shared pinned button on
  dock/activity bars/sidebar list shows a PreviewCard with schematic
  thumbnail, open/active state, badge and Open/Focus, Close panel,
  Pin/Unpin jump actions; `--pinned-hover-*` vars; Windows ships
  `both`, macOS ships `preview` as layout data;
  `.agents/notes/plans/styling-hover-preview.md`)
- [x] Taskbar labels mode never/always/when-full
  (`general.activityBarLabels` select; legacy booleans resolve
  true->always/false->never; when-full hides labels once labelled
  buttons no longer fit the measured bar width; Windows ships
  when-full as layout data)
- [x] Activity bar badge position var; dock badge vars separate
  from activity badge (see checked entries below)
- [x] Rail overflow behaviour var (scroll / shrink / overflow menu:
  `general.railOverflow` menu mode partitions the pinned tail behind
  a more button on activity bar, taskbar and dock, active panel
  always visible; `.agents/notes/plans/styling-rail-overflow-menu.md`)
- [x] Rail icon container shape (§F) for dock buttons
- [x] Auto-hide reveal delay + hide delay settings
- [x] Magnification falloff radius var
- [x] Activity bar badge position vars (`--activitybar-badge-offset-x/-y`);
  dock badge vars separate (`--dock-badge-*`, chaining to shared badge)
- [x] Rail overflow behaviour setting (`general.railOverflow`
  scroll/shrink/menu on activity bar, taskbar and dock)
- [x] Magnification falloff radius setting
  (`general.pinnedDockMagnificationFalloff`, icon-width multiples)

## O. Tab strip

- [x] Tab colours (bg/fg/active/hover/border), active top border
  colour/width, dirty indicator
- [x] Tab bar height, control size/icon/gap/radius, pill height,
  tab spacing vars
- [x] Tab display enum (icon/text), style enum, plus alignment
- [x] Tab min/max width vars (`--tab-min-width`/`--tab-max-width`)
- [x] Tab close button visibility mode (`appearance.tabCloseVisibility`
  hover/always/never, theme-managed; VS Code profile = hover)
- [x] Preview-tab italic toggle (`editor.previewTabItalic`, default on,
  theme-managed; stamps `html[data-preview-tab-italic]`, off keeps
  preview labels upright)
- [x] Preview-tab label vars (`--tab-preview-font-style/-weight/
  -foreground/-opacity`, stock italic; VS Code ships italic as data)
- [x] Tab separator width/colour vars (`--tab-separator-*`, molded)
- [x] Group header (split) styling vars (`--tab-group-header-*`
  background/foreground/border/width)

## P. Status bar

- [x] Status bar bg/fg/border/height/element-height/align/font
  size vars; element set is shell-layout data
- [x] Status item padding/gap vars (`--statusbar-item-padding-x`/`-gap`)
- [x] Status item hover/active background vars
  (`--statusbar-item-hover/active-background`)
- [x] Remote/attention segment colour vars (`--statusbar-remote-*` /
  `--statusbar-attention-*`, `data-status-segment`; VS Code remote blue)

## Q. Omnibar / command palette

- [x] Omnibar location enum (titlebar/statusbar/activity-bar/
  floating/hidden), radius/bg/border/chip vars, backdrop
  style/blur/colour/opacity
- [x] Chip inset = spacing token, concentric radius
- [x] Omnibar width/min/max vars per location
- [x] Palette width/row height/radius/shadow vars
- [x] Palette group header + shortcut kbd styling vars
- [x] Search field icon size / clear button vars

## R. Menus, dialogs, popovers, tooltips, toasts

- [x] Context menu fully customisable (config layer, custom
  actions); custom tooltips, never native `title=`
- [x] Overlay blur var; popover palette
- [x] Menu row height/padding/radius vars (`--menu-row-*` over the
  density tokens, `--menu-item-radius` concentric; inset/select
  indicator space is an offset from the padding var)
- [x] Menu separator spacing/colour vars (`--menu-separator-*`)
- [x] Dialog width scale + radius + shadow vars
  (`--dialog-width-scale`/`--dialog-padding` in the primitive so
  caller `sm:max-w-*` still wins; footer margins track padding)
- [x] Tooltip radius/padding/font vars (`--tooltip-*`)
- [x] Toast position/width/radius/duration settings (width/radius/
  shadow/padding/gap/offset vars `--toast-*`;
  `appearance.toastPosition` six placements + `appearance.toastDuration`
  2–30s, both theme-managed, macOS profile ships top-right; top
  placements flip the stack geometry)
- [x] Sheet/drawer width vars (`--sheet-width`/`-shadow`/`-gap`)

## S. Controls & forms

- [x] Input border colour var; react-colorful everywhere
- [x] Button variants padding/radius/font vars (`--button-padding-x`/
  `-gap`/`-font-size`/`-font-weight` on default+lg sizes via
  `data-size`; `--button-radius` §G)
- [x] Input height/padding/radius vars per density (`--input-height`
  defaults to the density control height, `--input-padding-x`)
- [x] Toggle/checkbox/radio size + checked colour vars
  (`--checkbox-*`, `--switch-*`; no radio primitive exists)
- [x] Slider track/thumb vars (`--slider-track-*`/`-range-*`/`-thumb-*`)
- [x] Segmented control styling vars (`--segmented-*` on tabs-list)
- [x] Kbd key styling vars (`--kbd-*` in the primitive, so tooltip
  kbd overrides keep working)

## T. Editor & terminal

- [x] Editor palette incl. syntax (22 vars), Monaco theme derived
  from vars, profiles re-theme live
- [x] Terminal palette (20 vars), cursor style/blink settings
- [x] Full VS Code token-colour key coverage (see parity/vscode
  §29) mapped onto editor vars (22 new `--editor-*` syntax vars —
  constant/property/parameter/namespace/enum/member/type-parameter/
  builtin/decorator/macro/event/readonly/regexp/escape/unit/invalid/
  heading/link/punctuation/label/selector/modifier — chain defaults
  reproduce stock, Monaco rules name every semantic type, VS Code
  ships Dark/Light Modern hex as data)
- [x] Editor line height / letter spacing vars
  (`--editor-line-height` 0 = density preset, positive overrides;
  `--editor-letter-spacing`, `--editor-cursor-width`,
  `--editor-padding-y` defaults to `--main-gap`; all read in
  `useMonacoOptions`, clamped via `parseThemeVarNumber`)
- [x] Gutter width / line-number padding vars
  (`--editor-gutter-width` = Monaco `lineDecorationsWidth`,
  `--editor-line-number-min-chars` = `lineNumbersMinChars`)
- [x] Minimap width/opacity vars (`--editor-minimap-max-column`
  is the width proxy Monaco exposes, `--editor-minimap-scale`,
  `--editor-minimap-opacity` feeds `minimap.foregroundOpacity`)
- [x] Breadcrumb height/font vars (`--breadcrumb-*` 14 vars:
  height/padding/gap/font/size/weight/foreground/active/separator/
  hover/item, Editor group; `EditorBreadcrumbs` consumes via
  `[data-editor-breadcrumbs]`, stock defaults reproduce the slim
  bar, VS Code ships 22px/13px + colours as data both modes;
  `.agents/notes/plans/styling-breadcrumb.md`)
- [x] Terminal padding vars (`--terminal-padding-x/-y` container
  inset, FitAddon accounts for it; `--terminal-line-height`/
  `-letter-spacing`/`-cursor-width` xterm options, live on theme
  change)

## U. Chat surfaces

- [x] Chat column width, font size, line height, bubble
  bg/radius/padding/max-width, composer bg/border/radius/font/
  shadow, sidebar width/bg, row height/radius/font vars (18)
- [x] User/assistant alignment enum (`chat.messageAlignment`
  bubble/full-width/bubbles, theme-managed; assistant bubble
  bg/radius/max-width vars)
- [x] Composer button size/gap vars
  (`--chat-composer-button-size/-gap`, inline pill scales 1.125x)
- [x] Code block radius/padding/header vars
  (`--chat-code-radius/-padding-x/-padding-y/-header-height`)
- [x] Message spacing var (`--chat-message-spacing`)

## V. Panels (generic)

- [x] Shared PanelLoading/Error/Empty/SignInRequired states
- [x] No secondary headers; tools in global titlebar toolbar
- [x] Panel interior padding token (`--panel-padding` +
  `--panel-section-gap`, shared panel states; panels adopt on touch)
- [x] Empty-state icon size/opacity vars (§F)
- [x] Panel interior padding token (§C)
- [x] Panel sidebar width default var (apps may have own sidebars,
  consistent with main; `--panel-sidebar-default-width` plus
  `-min-width`/`-max-width`, stock 0 = each panel's own prop
  default/bounds, a pinned value wins over the prop, a user-dragged
  persisted width wins over both; read live in `PanelSidebar`)
- [x] Empty-state icon size/opacity vars (§F;
  `--empty-state-media-size` (chains to the existing
  `-icon-size`; `-opacity` already governed the surface) / `-radius`
  plus `-gap`/`-padding`/`-max-width`, consumed by `ui/empty`)
- [x] Inspector/form section styling vars shared by editor panels
  (`--inspector-section-padding`/`-gap`, `-row-gap`,
  `-section-header-*` type/colour, `-label-font-size`,
  `-control-radius`; shared `panelSection`/`panelHeading` + Num/Sel
  rows in illustrator panel-controls, adopted by TypePanel)

## W. Profile & layer system

- [x] Profile = folder of JSON layers (layout/colour/ui-icons/
  file-icons/context-menu) + manifest
- [x] Layer stack resolution defaults → stack → user tweaks;
  built-ins never mutated; theme-managed keys only
- [x] Settings scoped per profile; first-visit inheritance of
  non-managed preferences
- [x] User profiles local + Postgres + disk mirror, zip
  import/export, VS Code theme import
- [x] No `if (profile === …)` in shell code (grep gate in
  vscode plan)
- [x] Layer diff view: Settings → Profiles “What it changes”
  (`ProfileDiffView` over pure `src/lib/profile-diff/`): active stack
  or any profile vs schema/extra defaults, per setting with winning
  layer + overridden layers; theme vars/icon mappings/context menu
  diff per subkey, filterable
- [x] Profile export includes dock/rail settings + vars (unit test
  round-trips `general.pinnedDock*`/`activityBar*` + theme vars
  through folder export/import and asserts every dock/rail key is
  theme-managed)
- [x] Per-profile keybindings layer (`keybindings.json` layer kind;
  `keybindings.overrides` theme-managed, merged + user-diffed per
  command, sanitised on parse, captured by save-current-as-profile;
  keybindings editor reset pins the default over a stack binding)
- [x] Profile inheritance (manifest `extends`; activation stacks the
  parent chain first, child overrides per key; cycle/missing/depth
  guarded; Extends picker for user profiles; layer diff + modified
  detection use the expanded stack)

## X. Authoring tools

- [x] Theme editor over registered vars, grouped
- [x] Shell-layout edit mode (drag elements, hide regions)
- [x] Settings panel schema-driven, per-profile banner
- [x] Live geometry probe overlay in edit mode (toggle in the shell
  edit panel; pure engine `src/lib/geometry-probe/` measures sibling
  gaps, region insets, main-card half-gap insets, dock offset and rail
  pitch against the live tokens, draws each junction with its px and
  pass/flex/warn/fail status, fractional origins warn)
- [x] Live geometry probe overlay (spacing measurements) in edit
  mode
- [x] Contrast warnings in theme editor (§K)
- [x] Var search + "where used" in theme editor
- [x] Var search + "where used" in theme editor (search folds
  diacritics and matches editor kind; each row shows consumption
  counts by area from the generated `theme-var-usage-data.ts` index —
  `scripts/theme-var-usage.ts`, staleness unit test — plus registry
  chaining: vars whose defaults reference it)
- [x] Dock/rail preview in settings (miniature surface)
- [x] Import macOS/Windows/VS Code theme files into layers
  (VS Code colour-theme JSON, Windows `.theme` INI + colorization
  accent, Windows Terminal schemes, iTerm2 `.itermcolors` plist —
  all recognised by content in `profileFromFiles`, landing as
  colour-only user profiles; `src/lib/theme-import/`)
- [x] Dock/rail preview in settings (miniature surface):
  Settings → Pinned panels renders a live scaled stage from the same
  settings snapshot + `--dock-*`/`--activitybar-*` vars as the shell
  (all placements, hover magnification, caption readout)

## Y. Verification

- [x] Verify: docs freshness, parity counts, format, lint,
  typecheck, build, smoke, bundle budgets, knip, unit + e2e
- [x] Frozen acceptance tests + ratchets + docs-drift gate
- [x] Parity counter covers every `.agents/notes/parity/*.md` + this file
  (`scripts/parity-count.ts` discovers parity files by listing, adds
  this file + UX-IMPROVEMENTS; verify reports each + total)
- [x] Headless screenshot diff per profile vs reference set
  (`scripts/visual-regression.ts`: signed-out shell + every built-in
  profile seeded via profileState, reviewed baselines in
  `tests/visual/shell-<profile>.png`, `--surface` filter; profile ids
  pinned to resourcepack manifests by unit test)
- [x] Geometry assertions: junction spacing equal, dock offset =
  setting, rail pitch = button + spacing, all profiles
  (`scripts/geometry-probe-headless.ts` in verify's headless section:
  every built-in profile seeded signed-out via the anonymous settings
  mirror like visual-regression, `--profile <id>` narrows to one, plus
  the signed-in shell; §X probe engine over live rects, screenshot per
  profile; rail pitch asserts against the surface gap token
  `--dock-gap`/`--activitybar-gap`, dock offset against
  `data-dock-offset` from `general.pinnedDockOffset`; region inset
  measures the chrome wrapper `data-shell-region-chrome` (padding
  owner), not the inner region container; a profile with no
  junction/offset/pitch measurement, or measuring nothing, fails)
- [x] Grep gate: no hardcoded colour/size literals in shell
  components outside var defaults (ratchets `shellHardcodedColours`
  baseline 1 — the colour-input hex fallback — and
  `shellArbitraryPx` baseline 69, both shrink-only in verify;
  comment/placeholder example copy exempt)
- [x] Grep gate: no profile-name branches anywhere in `src/`
  (ratchet `profileIdentityBranches` baseline 0, all comparison
  forms + membership tests; window-controls style enum exempt)

---

## Dock slice status (2026-12-27)

Implemented with this document: dock position incl. top, alignment,
edge offset (fixing the float-too-high stacking on status bar
height), size range 16–128, magnification scale, auto-hide, labels,
running-indicator + settings-button toggles, `--dock-*` material
vars registered in the theme editor, right-click Dock submenu,
macOS profile pinning dock behaviour + material as data. Remaining
dock items are the unchecked §N/§H/§F boxes above.
- [x] Rail overflow behaviour var (scroll / shrink / overflow menu)
  scroll/shrink on activity bar, taskbar and dock; overflow menu remains)
  forms + membership/startsWith + switch/case + profile-id lookup
  tables, every shipped built-in id incl. windows-xp/zed;
  window-controls style enum exempt; stale duplicate open boxes
  deduped 2026-12-28 — 239 checked / 7 genuinely open)
(`src/lib/theme.ts`), 103 settings (`settings.json`), 6 profiles
(`profiles/{dockflow,macos,windows,vscode,claude,chatgpt,zed}/`, each a
- [x] Text vars (shadow, font stack, transform) get structured
  editors instead of free text (`ThemeVarStructuredEditor`, §A)
- [x] Window backdrop tint follows accent/wallpaper (mica)
- [x] Minimize effect choice (genie/scale/none) for floating
  windows (`appearance.windowMinimizeEffect`, theme-managed, tiled +
  floating, restore reverses; gate `tests/unit/window-minimize.test.ts`)
- [x] Preview-tab italic toggle (no preview/ephemeral tabs yet)
- [x] Breadcrumb height/font vars (no breadcrumb UI exists yet;
  lands with that element)
