# AGENTS.md — Dockflow

Self-maintaining: **every agent that changes this repo updates this file in the
same change** when it adds a panel/feature, changes architecture/conventions,
discovers a gotcha, or fixes a bug class worth not repeating. Keep it short and
accurate; delete stale lines instead of appending contradictions. Date entries
that may age. Do not record secrets, tokens, or personal data here.

## What this is

Dockflow: desktop-style web app (Tauri for desktop build, never Electron).
Owner: Patrik. Dev runs on Muse's VM; live client on Patrik's Mac at
`http://127.0.0.1:5173` (reverse SSH tunnel) and tailnet-only
`https://mac.taildbbf82.ts.net:8443` (Tailscale Serve). No public exposure,
every commit pushed straight to GitHub, local branches always match remote — enforced by `.githooks/post-commit` + `bun run github:sync` exit-failure on mismatch (Patrik 2026-12-27/28).

## Stack

Bun, React 19, TypeScript, Rsbuild, Tauri (scaffold; builds on Mac, no Rust on
VM), Dockview, i18next (EN/CS/SK), Zustand, PostgreSQL (plain, never Supabase;
embedded cluster, data `.postgres-data/`) + Drizzle, tRPC + TanStack Query,
Better Auth, Tailwind 4 + shadcn Base UI Nova (33 ui primitives in use; toast/field are the Base UI forms),
Biome, Monaco, xterm.js (Bun PTY), Motion, Lucide Animated (UI icons),
Simple Icons (file/product icons), TanStack Virtual/Table, React Flow + Dagre,
simple-git + dugite, Octokit, @vscode/ripgrep, @parcel/watcher,
react-diff-view, mermaid, mysql2, react-colorful, @dnd-kit, Vercel AI SDK +
LiteLLM gateway, ACP SDK, Scramjet (browser tab), Tiptap + Typst + pandoc
(document tab), @noble/ciphers+hashes + otpauth + cbor-x (keychain).
Hairline UI in `src/components/hairline/` (319/343; 24 Pro missing),
React Bits in `src/components/react-bits/` (242). Vendor dirs lint-exempt.
Binaries in `~/workspace/tools/`.

## Rules from Patrik (binding)

- **This codebase is entirely Assistant's** (Patrik 2026-12-27): do anything to
  make it better; never be scared to delete or rewrite anything. No legacy
  preservation for its own sake — if a rewrite is cleaner, rewrite.
- **Ultracustomizable is the goal** (Patrik 2026-12-27): customisation depth
  (theme vars, shell layout, keybindings, highlight/tab styles, placements)
  is a feature, not over-engineering. Never cut customisation for simplicity;
  make it consistent and discoverable instead.
- **No profile or person special cases** (Patrik 2026-12-27, hard rule; app is for anyone, no hardcoded assistant/owner identity — per-install config e.g. `DOCKFLOW_ASSISTANT_NAME`): everything
  goes through the customisation system; no profile gets special-case
  components or `if (profile === …)` branches. If a profile look (e.g.
  VS Code exact match, `docs/plans/vscode-profile.md`) needs something,
  add a general customisation option usable by all profiles.
- **Plan first, proper contracts** (Patrik 2026-12-27): before building a
  feature/system, write the plan + contracts (types, APIs, JSON schemas,
  hook interfaces, persistence, migration) in `docs/plans/` or ADR; build
  against the contract; update contract when reality changes.
- **Docs positive-only and always current** (Patrik 2026-12-27): contracts,
  rules and docs state what the system does/is (positive statements), kept
  up to date in the same change; stale/negative framing gets rewritten,
  not appended to. Verify script enforces freshness.
- **`.agents/TODO.md` is the canonical todo list, symlinked at root as `PLAN.md`** (Patrik 2026-12-27 21:46; table 22:07–22:09; moved 22:54):
  ONE table, columns # | Item | Section | Priority | Active | Branch | Related artefacts | Status/counts. Sections Urgent/Priority/Active/Backlog/Integration/Decisions/Infra/Done (emojis in Section values), Priority P0/P1/P2/P3/— shared, stable globally-unique numbers (moves keep number, never reused). Backlog order: Styling, Repository, God-files, Autonomy, Strict-plus, then rest. Every completion/merge/request/decision updates it same-change; todo answers read from it complete, no sample.
- **Entire app API as MCP** (Patrik 2026-12-27): AI features work by
  exposing the whole app API (tRPC procedures + panel actions) as an MCP
  server; agents get exactly human-level control through the same API,
  permissions and confirmation gates. No bespoke per-feature AI plumbing.
- **Final architecture first** (Patrik 2026-12-27): build the end-state
  architecture immediately (e.g. WebGPU renderer), never a throwaway
  interim that will be replaced.
- **Commit per atomic change, push straight to GitHub** (Patrik
  2026-12-27 22:55): every completed atomic change gets its own commit
  immediately, then `bun scripts/github-push.ts` pushes the branch;
  working tree stays clean between changes. Failed push = not done.
- **Production commercial grade** (Patrik 2026-12-27): Dockflow targets
  Anthropic/OpenAI-grade production quality in UX, polish, reliability,
  onboarding, error/empty/loading states, microcopy and accessibility.
  `docs/UX-IMPROVEMENTS.md` is the exhaustive prioritised checklist.
- **Consistent, polished, unified, powerful** (Patrik 2026-12-27): every
  surface follows the same systems (hooks, spacing token, highlight style,
  context targets, omnibar contributions); polish is a requirement, not a
  phase; unify duplicated implementations; prefer the powerful general
  mechanism over one-off features.
- **Design principle** (Patrik 2026-12-28):
Form follows function.
- **Dependency choices: discuss first.** Before adding features, propose
  dependencies with trade-offs and ask. Never pick libraries unilaterally.
  Inherent deps of an explicit "add all" install are OK; flag them.
- Panels/apps are content-focused: **no secondary headers/toolbars inside
  panels**. Tools live in the titlebar via hook/contribution systems:
  toolbar registry (`src/lib/toolbar.ts`), context-menu contributions,
  keybinding registry (`src/lib/keybindings.ts`, rebindable, when-clauses over context keys, VS Code-format keybindings.json editor `src/lib/keybindings-json/`), custom tooltips
  (`src/components/Tip.tsx`, never native `title=`), omnibar contributions
  (`useOmnibarContribution`).
- **One global toolbar for every tab** (Patrik 2026-12-27, ADR-0026,
  contract `docs/plans/global-toolbar.md`): `GlobalToolbar` component,
  shell element `toolbar-actions`, titlebar right in profiles
  (shell-layout v3 migration appends it once to saved layouts),
  movable in edit mode, overflow menu, `general.toolbarLabels`
  icons|icons-labels. Default Dockflow layout hides the titlebar,
  sidebar toggle at the status bar's right edge; whenever the global
  toolbar is not visible (hidden region / not placed) every panel
  renders its own toolbar (`PanelToolbar`, `general.panelToolbar`
  auto|always|never, `--panel-toolbar-*` vars). Contents = focused-target
  actions first (`useToolbarFocus({panelId,key,type,label,actions})` in
  `src/lib/toolbar-focus.ts`, registered by the component owning
  selection state; one target, most recent identity wins, hidden while
  its panel is inactive, focused ids win dedupe), then the active
  panel's `actions`. Status readouts are `status` contributions.
  Sidebars/composers/find bars/pagination/canvas palettes+inspectors
  are content and stay in-panel.
- **Context menu is target-aware** (`src/lib/context-target.ts`): actions
  depend on WHAT was clicked, not just the active panel. Elements declare
  `{...ctxAttrs('file', { path, name, label })}` (`data-ctx-type` + payload);
  the owning component registers `useContextActions(['file'], target => …)`
  (return null to decline). Target actions render top-level; panel
  contributions come from the target's panel; secondary groups stay in
  submenus. Built-in resolution: tab/link/image/db-cell/terminal/editor/
  input/diagram node+edge/chrome/empty. No per-component `ContextMenu`
  wrappers for app targets — register a provider instead. Right-clicking a
  non-active tab acts on that tab (by-id ops in `src/lib/layout.ts`).
- **Context menu fully customizable** (`src/lib/context-menu-config.ts`,
  Settings → Context menu): `general.contextMenu` JSON layer (profile
  folders ship it as `context-menu.json`, a stackable theme layer) filters/
  renames/reorders/regroups hook actions per target type (`*` = everywhere;
  group name = submenu, `primary` = top-level; submenu order/renames too)
  and adds custom actions (command/panel/file/url/shell-in-terminal, with
  `{path}`/`{name}`/`{label}`/`{href}`/`{src}` templates). Hook
  contributions remain the source; customization only transforms them.
  Built-in sections are ToolbarAction lists with stable ids
  (`clipboard.*`, `window.*`, `layout.*`, `view.*`, `app.*`, `tab.*`).
- Apps may have their own sidebars, consistent with the main sidebar.
- Everything persists localStorage + Postgres per account ("data everywhere"); DB contract `docs/plans/database-design.md` (owner-scoped + FK-indexed tables enforced by `scripts/db-audit.ts`, UUIDv7 for new tables, jsonb payloads + promoted columns).
- Save via File menu / Cmd+S. One account control only (sidebar footer).
- No pop-out windows (removed; saved popouts restore as floating).
- Unified chrome: sidebar/titlebar/statusbar one shell surface, no borders
  between them, main area rounded inset card, **one uniform gap on all sides**
  (titlebar, statusbar, sidebar, secondary panel, window edges).
- Shell spacing single-source: `--shell-spacing` (= `--main-gap`, snapped
  even px) governs card gaps, bar padding/element margins/sibling gaps,
  sidebar content margin, tab strip inset/gap and omnibar internals;
  `--tab-spacing` = 1.5x is the one documented multiple. One owner per
  container AND per junction (Patrik 2026-12-27: spacings must match
  everywhere; main-card margin + chrome padding stacked to 2x at every
  junction): card gap OR chrome padding, never both. Chrome padding
  lives on the window side only — bar height = element height
  (`--chrome-element-height`, density small-control snapped to px,
  24px floor) + 1x spacing, elements flush to the card-facing edge;
  sidebar column padding window side 1x / card side 0; collapsed rail
  width = button + 1x; icon pitch everywhere = button + 1x (region,
  menu, toolbar, pinned, menubar gaps all 1x). Tab bar inside the card
  keeps element + 2x. Theme-editor titlebar/statusbar height vars no
  longer size the bars. Density scales element heights, never the
  spacing token. Ownership table: index.css "Shell spacing" block; live geometry probe (edit-mode toggle, `src/lib/geometry-probe/`) measures junctions vs the token.
- Tab style = shape only; highlight style = active indication, consistent
  across the whole UI (enum setting); preview-tab label = `--tab-preview-*` vars.
- Tab pill spacing: equal gaps edge→icon→text→close→edge; solid button
  variables, no alpha tints; radius = button radius, not fully rounded.
- Animated icons everywhere an equivalent exists (`AnimatedIcon.tsx`);
  `appearance.animateIcons` toggle; respect reduced motion. Icon sizes:
  exactly three shared tokens (`--icon-size-sm`/`--icon-size`/
  `--icon-size-lg`, adjustable, gate `tests/unit/icon-size-tokens.test.ts`).
- Standards (Patrik 2026-12-28, gate `tests/unit/standards-audit.test.ts`):
  neutral OLED dark default, no purple default accent/chart/mermaid,
  no page titles (`<h1>` in app surfaces), one shell sidebar, dead
  settings forbidden (wire or delete; allowlist stays empty). Defaults
  only — every value stays adjustable via settings/theme vars.
- Motion/focus contract (`docs/plans/motion-and-focus.md`): durations/easings
  from `--motion-*` tokens only; `appearance.motion`
  (system/full/reduced/off, theme-managed) stamps `html[data-motion]`;
  reduced/off + OS query collapse all durations app-wide and gate JS
  motion (dock magnification, icons) via `src/lib/motion-preference.ts`
  (`useReducedMotion`, `docs/plans/ux-phase5.md`); one 2px
  `var(--ring)` keyboard ring everywhere (global `:focus-visible` fallback
  in index.css); colour/opacity/transform transitions only, panel switches
  instant.
- react-colorful picker everywhere colours are edited; no native colour inputs.
- Secrets in `.env`, never chat. `.env` files are 403 via file APIs
  (except `.env.example`).
- Files/Source Control tab and sidebar views share unified components.
- **Everything through the server, client frontend only** (Patrik
  2026-12-27, entire app): formula calc, file parsing/conversion/export,
  search, git, DB, AI, browser proxy, rendering heavy work on the server;
  client renders UI, sends edits, receives results/diffs. Exceptions by
  design: keychain vault crypto (client-side, zero-knowledge) and UI state.
- Office parity: Sheet (Excel), Slide (PowerPoint), Document (Word) feature
  checklists in `docs/parity/` — parity means every box checked + verified.
  checklists in `docs/parity/` — parity means every box checked + verified. Document content controls (§11) live 2026-12-28: 10 kinds, properties, design mode, XML mapping pane, protection plugin (legacy form-field live verification pending; `docs/plans/document-content-controls.md`).
- Database parity likewise: `docs/parity/database.md` (191 items, 31 checked /
  160 open at 2026-12-28 audit vs the 2026-12-27 DB design research;
  46 tables, owner-scoped single-user foundation checked, workspaces/
  nodes/RLS/migrations/search/blobs/audit/backup/DB-tests open).
  checklists in `docs/parity/` — parity means every box checked + verified. Document content controls (§11) live 2026-12-28: 10 kinds, properties, design mode, XML mapping pane, protection plugin (legacy form-field live verification pending; `docs/plans/document-content-controls.md`).
  KiCad PCB designer parity likewise: `docs/parity/kicad.md` (531 items),
  contract `docs/plans/kicad-editor.md`; approved stack Clipper2, custom
  router, ngspice, three.js/OCCT. Schematic + PCB sub-editors live
  (`src/lib/kicad/`, s-expression round-trip, ERC/DRC, manufacturing
  outputs, calculators, board setup/stackup/net classes + expanded DRC,
  placement align/distribute/arrange/arrays + properties/swap/groups/halos, 3D viewer scene/collision/
glTF/VRML, symbol + footprint editors: wizards/checkers/pad arrays, SPICE simulation via ngspice 42 in ~/workspace/tools/ngspice, manufacturing outputs: fab presets/IPC-2581/ODB++/plots/drawings/job sets, import/export: Eagle/EasyEDA/gEDA/PADS/netlist + DXF/STEP/IDF/SVG with conversion reports, libraries/content manager, sandboxed Python scripting + plugins + headless CLI, customisation/keymaps/themes/accessibility, round-trip/verification harness, project lifecycle wizard/save/autosave/legacy/snapshots, schematic fields/variants/preset BOM, zones/keepouts/copper fill, board graphics/outline/dimensions/barcodes/tables/origins, schematic selection/find/block/inspector/history, schematic symbols chooser/multi-unit/De Morgan/properties/pin-table, schematic wiring routes/buses/labels/net colours, schematic hierarchy sheets/pins/project nets/intersheet refs, board sync forward/back annotation + cross-probing, project home recent/tree/gallery/title-block, schematic canvas pan/zoom-to-cursor/grid/snap-override/cursor/rulers, schematic clipboard copy/cut/paste-special + drag-keep-connections, routing remainder: predefined-size pickers/via shove/snap-optimize toggles/V mid-route via/net colour+isolated/skew tuning), `kicad.*` auto-MCP;
  `scripts/kicad-smoke.ts`.
  Blender 3D parity likewise: `docs/parity/blender.md` (715 items),
  contract `docs/plans/blender-editor.md`; slices 1–28 live 2026-12-27:
  mesh operators (bevel/loop-cut/bisect/knife), modifier + constraint
  stacks, curve/metaball/text/surface/lattice/empty/light/camera/speaker/volume/point-cloud objects, sculpt mode (30 brushes, stroke methods/jitter/lazy mouse, mask/face-sets/paint/hide/trim incl. lasso, filters, voxel remesh, dyntopo split/collapse, multires, radial/tile symmetry + lock), vertex/weight paint (blend modes, vertex groups, palettes), brush assets + texture-masked brushes + falloff/pressure curve editors + F modal sizing, UV unwrapping/editing (seam unfold, smart/projections/lightmap/follow-quads, island pack/edit, multiple maps, glTF TEXCOORD_0), materials (data-blocks/slots/face assignment, full Principled BSDF, library, preview, glTF KHR extensions), shader nodes (60+ catalogue, graph operators, deterministic evaluation driving Principled/viewport/glTF), image data-blocks + texture paint slots (generated/uploaded/packed images, channel layer stack, UV painting, glTF baseColorTexture), baking (14 types UV-space, BVH shadow/AO, selected-to-active/cage/UDIM, bake-all), shader node groups (typed interface, create-from-selection, nested flattening, JSON append/link), world + light shader nodes (world data-blocks/active world/mist, Background/Sky/volume, Light Path ray split, Emission/Light Falloff/IES node lights, viewport + bake environment), geometry nodes core (node-group data-blocks + geometryNodes modifier with exposed inputs, 56-node catalogue, point/face/instance fields, distribute/instance/realize, named attributes + spreadsheet + warnings), particles & hair core (per-object emitter/hair systems, seeded emission, Newtonian/keyed physics, children/kink, groom brushes, bake, convert curves/point-cloud), grease pencil core (slice 36 §14: layered keyframed strokes, draw/fill/erase/edit operators, materials, onion skinning, interpolation, convert curve/mesh, glTF ribbon fallback; sculpt/modifiers/FX/line-art/SVG-PDF slice 37)
  — all server-side (`src/lib/blender/`), viewport echo + glTF
  export applied, auto-MCP.
  Fusion 360 CAD parity likewise: `docs/parity/fusion360.md` (720 items),
  contract `docs/plans/fusion360-editor.md`. Slice 3: solid core in
  OCCT worker (primitives/revolve/fillet/chamfer/shell/draft/
  hole/mirror/patterns/scale/move), parameters+expressions resolved,
  timeline suppress/reorder, feature error states keep previous body.
  Slices 4-6: sweep/loft/coil/pipe/split, construction geometry, surfaces,
  sheet metal, assemblies (components/external+derive, 7 joint types,
  motion links, interference/clearance/BOM), history/configurations,
  materials/appearance, simulation, generative SIMP outcomes, CAM
  setups/tools/2D+3D/turning/probing/additive/cutting/inspection/
  simulation/posts, drawings, render/animation, electronics, customisation, accessibility/i18n, verification harness, documents/projects templates/library/properties/settings/recovery, versioning/branching/merge/reference-pins, collaboration, import STEP/IGES/DXF/SVG/STL/OBJ/PLY/3MF base features + standard parts, export STEP AP203/214/242 XCAF names/colours + IGES/STL/3MF/OBJ/glTF/USD/PLY, selection/batch, BOM/parameters/reports, viewport, sketch geometry + hosts/roles/text/projection/dimensions/glyphs/inference, hole/thread + dress-up depth, patterns/mirror, surfaces creation+boundary (slice 32, 535/718). Bodies/components (§4, `agent/annie-cad-33-bodies`): many bodies per component (New Body = compound solids, kernel per-body split), per-body name/material/properties, body↔component conversion, active-component feature stamping, ground/rigid groups, independent component origins (`cad.bodies.*`, BodiesSection). Custom LM solver pending.
- **Code quality (Patrik 2026-12-27, binding):** DRY; self-explanatory names
  — a function is named for exactly what it does, no vague
  `handle/process/do/getData/utils` names; **one function per file, file
  named same as the function** (kebab-case file, e.g. `parse-css-color.ts`
  exports `parseCssColor`); **no generic `utils`/`helpers`/`misc`/`common`
  files** — a helper lives in a file named after itself, grouped by domain
  folder when needed; clean minimal code, delete dead code instead of
  commenting it out. Pragmatic exceptions (documented, not loopholes):
  React component files (one component + its private subcomponents/props),
  type/interface-only files, constants/registries/schemas (settings, theme
  vars, DB schema, shell elements), barrel re-exports during migration, and
  vendor/generated code (shadcn ui, Hairline, React Bits). New code follows
  the rule immediately; existing multi-function files are split
  incrementally per `docs/CODE-QUALITY.md` — never grow them.
- **Lint/format/typecheck are gates, not suggestions:** Biome (format +
  lint, tightened rules in `biome.json`) and `tsc --noEmit` run in
  `bun run verify`; a change is not done until format, lint, typecheck and
  build pass. Warnings introduced by your change are yours to fix.

## Performance (Patrik 2026-12-27: lag/input latency first, load second)

Budgets (dev live client, the one Patrik uses): typing/omnibar/tab switch
< 50 ms to paint; panel open instant from idle-prefetched chunk (< 100 ms,
skeleton immediately otherwise); shell interactive < 2 s; initial JS ≤ 2.6 MB raw / 700 kB gzip, CSS ≤ 550 kB raw / 80 kB gzip
(single source `scripts/perf-budget.ts`; AGENTS/PRD/verify all point
there). `bun run verify` enforces bundle budgets + headless latency
medians (`scripts/latency-check.ts`, 4x regression gate).

- **Interaction latency beats load time.** Never re-render the shell on a
  keystroke: subscriptions are per-key/per-slice (`useSetting` snapshots
  the value, Zustand selectors select primitives), memoize list rows
  (chat messages), debounce server search, keep typing state local.
- **No heavy imports in the shell.** Panels, dialogs and palette are
  `lazy()` + idle-prefetched (`prefetchPanelsOnIdle` in `src/lib/layout.ts`);
  Monaco/mermaid/pdf/tiptap/xyflow/xterm/scramjet only in panel chunks,
  their CSS imported by the panel, never index.css.
- **Barrel imports are guilty until proven tree-shaken.** `simple-icons`
  pulled all 3,478 icons (~12 MB dev) — use `src/lib/brand-icons.ts`
  subset. `lucide-animated` is a 1.4 MB barrel without `sideEffects:false`
  (rspack rule in rsbuild.config.ts marks it). Check any new icon/component
  library the same way before adopting.
- **Tailwind scans vendor dirs by default** — hairline/react-bits are
  `@source not` in index.css with explicit `@source` lines for used
  hairline components; add a line when adopting another.
- Query defaults: staleTime 30 s, no refetch-on-focus; live surfaces opt
  in explicitly. Server does processing (rule above); client echoes
  optimistically and reconciles diffs.
- Dev: Rsbuild `lazyCompilation` + `buildCache` (config change needs dev
  restart). Measure headlessly (`~/workspace/tools/pwtest/perf.mjs`)
  before/after; report numbers, not vibes.

## Architecture notes

Moved to [`docs/agents/architecture.md`](../docs/agents/architecture.md)
(autonomy phase 2 split: this file holds binding rules + gotchas;
reference/history load just-in-time). Update it same-change.

## Gotchas (do not regress)

- `<p>` holds phrasing content only: lucide-animated icons render
  `<div><svg/></div>`, so AnimatedIcon/HoverAnimatedIcon (and ui/skeleton)
  inside a `<p>` is a hydration error — icon+text rows are `<div>`.
  Gate: `tests/unit/p-nesting.test.ts` (also covers p-rendering
  description primitives).
- Base UI trigger wrappers overwrite `data-slot` — target
  `[data-sidebar="menu-button"]` etc., not `data-slot`, for sidebar CSS.
- Floating windows float over the whole UI: Dockview clamps drag/resize
  to `.dv-floating-overlay-host`, which it syncs (inline) to the grid rect,
  so `boundedWithinViewport` alone bounds them to the main card.
  index.css pins the host `position:fixed; inset:0 !important` (viewport
  container, z 40 < menus/dialogs 50); positions serialize in viewport
  coords (`floatingCoords:'viewport'` in the blob; legacy main-area coords
  migrated on load). `addFloatingGroup` silently refuses edge groups —
  float via `floatGroup()` in `src/lib/layout.ts`, which routes edge-area
  panels through a fresh grid group and collapses the emptied area.
- Edge-group `initialSize` lands off by the collapsed-strip share (35px)
  on right/bottom (280px left sidebar → 315px on the right); `ensureAreaGroup`
  follows with exact `setSize`. `updateSettingsValues` merges into the
  in-memory snapshot, which holds DEFAULTS until `applySettings` runs —
  persisting a setting during `initLayout` through it wipes user settings;
  merge into `loadLocalSettings().values` instead (see `persistSetting`).
- Settings schema is `settings.yaml` only (`settings.json` is a stale
  duplicate; keys defined only there are dead — the form never shows
  them and `mergeWithDefaults` drops stored values). Every yaml key
  needs a live consumer; `settings-defaults.ts` is generated from the
  yaml and asserted equal by test. Location settings
  (omnibar/settings/language/secondary toggles) move their element in
  a customised shell layout on change (`withShellElementLocation`);
  `general.tilingLayout` re-tiles on edit and commands write it back.
- Base UI variants: `data-horizontal:` not `data-orientation` (giant tabs).
- cmdk: use `data-[selected=true]`, not presence selector.
- HMR resets module-level Dockview api — api on globalThis +
  `ensureLayoutWiring()`. Stale HMR chunks after restarts break clicks:
  advise hard reload after shell changes.
- `bunx` not on PATH; use `bun x`. TypeScript 7 removed `baseUrl`.
- Embedded Postgres as root: postgres user recreation, `umask 022`,
  o+x/o+rX perms; systemd PATH needs `/usr/sbin` (useradd) and
  `/opt/hatch-image/bin` (nested bun). LiteLLM hijacks `DATABASE_URL`;
  httpx needs bracketed-IPv6 `NO_PROXY` (fixed in unit).
- **VM egress needs the proxy; systemd inherits none.** Direct outbound
  TLS from the VM fails (intercepted: `tls: first record does not look
  like a TLS handshake`). Interactive shells get credentialed
  `HTTPS_PROXY` from the runtime; systemd services get nothing unless
  the unit sets it — this broke GitHub `gh` device login (and would hit
  Octokit, browser fetch, HIBP, LiteLLM providers). Units set
  unauthenticated `http://hatch-egress-proxy:3128` (works, cf.
  `ops/tunnel.sh`); `github-auth.ts` also falls back to it for `gh` +
  identity fetch (`DOCKFLOW_EGRESS_PROXY` override, empty disables).
  After editing a canonical unit, `ops/ensure-stack.sh` syncs it to
  /etc and restarts the stack (watchdog does this within ~10 min).
- **systemd services have no HOME** (`USER=root`, `homedir()` = `/root`):
  home-relative paths miss live while working in interactive shells —
  this broke pandoc/typst lookup (`~/workspace/tools/...`), so every
  Document conversion failed. Resolve tools relative to the source file
  (`document-tools.ts` `toolsBin`), and the API unit pins `HOME`,
  `PANDOC_BIN`, `TYPST_BIN`. Same class as the egress-proxy gotcha.
- Monaco crashes on short hex token colours (`#000`) — always normalise.
- `group.api.boundingBox` is relative to the Dockview root, not the
  viewport — add the root rect before using it for floating-window
  (viewport) coordinates, or windows spawn under the titlebar.
- `Bun.Terminal` does not setsid/TIOCSCTTY: spawn the shell via
  `setsid -c` on Linux or bash has no job control (Ctrl+Z/fg/bg).
- Gap measurements: group boxes touch by design (half-gap padding
  inside each); measure card borders (header/content rects), which
  sit exactly `--main-gap` apart on every side.
- Button-based cards/rows inherit `whitespace-nowrap shrink-0` — override
  with `min-w-0 shrink whitespace-normal` or text spills over neighbours;
  bare `grid` columns size to min-content — use `minmax(0,1fr)`.
- Scramjet SW: `URL.createObjectURL` doesn't exist in
  ServiceWorkerGlobalScope (stub before importScripts);
  `navigator.serviceWorker.ready`/`.controller` never settle/apply for
  the panel page outside scope `/scramjet/` — message
  `registration.active`. Scramjet core dereferences
  `parsed.trackedClient!.history` for document/iframe fetches but only
  creates a trackedClient when `clientId` is non-empty — the initial
  iframe navigation from the uncontrolled panel page has
  `event.clientId === ''`, so the SW must pass
  `event.resultingClientId` (aliased to the initiating frame's tracked
  client so history survives navigations) or every first load crashes
  with "Cannot read properties of undefined (reading 'history')".
  VM DNS resolves public hostnames to egress-proxy fake IPs
  (198.18.0.0/15); the SSRF guard (`src/server/upstream-url.ts`) exempts
  that exact shape (hostname, all answers fake-IP, proxy configured) or
  it blocks every site as "private".
- `selectedFile` in the store is only ever set, never cleared on tab
  close/switch — file highlighting must derive from the active panel
  id (`useActiveFilePath()` in `src/store/app-store.ts`), not
  `selectedFile`, or closed files stay highlighted.
- Sidebar column sizing contract (`instanceStyle` in ShellLayout):
  fixed elements (Pinned, account) are intrinsic-height, shrink 0;
  the growing lower section starts at flex-basis 0% and scrolls
  internally. Basis:auto + shrinkable siblings let a tall list's
  intrinsic height shrink Pinned's wrapper below its content, which
  overflowed and overlapped the section. List rows in the sidebar
  views need min-w-0 + truncate and grid lists
  `grid-cols-[minmax(0,1fr)]`, or the implicit grid column sizes to
  min-content and rows clip off the right edge.

- **Path/SSRF guards are shared, never re-implemented per panel:**
  `src/server/workspace-path.ts` checks requested AND symlink-resolved
  targets (`.env*` via symlink is refused; delete/rename of the link
  itself uses `allowFinalSymlink`), `src/server/upstream-url.ts` is the
  SSRF policy for browser + PDF proxy (DNS answers checked, redirects
  followed manually per hop; metadata/link-local always blocked,
  loopback only with browser's explicit local opt-in, LAN only where
  allowed). DNS-rebinding TOCTOU remains (fetch re-resolves).
  wisp-js options are process-global: fixed strict, never mutated per
  connection — per-request policy lives in the fetch/WS transport, so
  wisp cannot reach private/loopback even with allowLocalNetwork on.
  Terminal PTY env is an allowlist (`src/server/terminal-env.ts`),
  never `process.env`. Root internal dirs `data/` (GitHub tokens in
  `data/gh/*/hosts.yml`, profile mirrors, SQLite files), `.git/` and
  `.postgres-data/` are refused read+write by the shared guard
  (requested and symlink-resolved; nested `src/data/` stays ordinary),
  hidden in listings/search/watcher/git, and `data/` is gitignored.
  Built-in DB internal tables are hidden/blocked unless the owner
  account (Assistant-bridge rule) enables `database.showInternalTables`
  (server-protected key, stripped for non-owners on settings save);
  raw SQL on the built-in connection runs single-statement under the
  restricted `dockflow_panel` role (internal tables revoked, COPY to
  file/program and server-file functions denied) whenever they are not
  revealed. Read-only SQL is single-statement engine-enforced on every
  engine: PG extended protocol + read-only txn, MySQL dedicated
  `multipleStatements:false` connection + read-only txn, SQLite
  separate readonly connection (ATTACH/load_extension refused).
  Regression checks: `scripts/security-smoke.ts`.
- **Caps before buffering, one upstream fetch** (2026-12-27, plan
  `docs/plans/streaming-caps.md`): every server body read goes through
  `readBodyWithCap` (streaming counter, cancels producer at cap);
  `fetchUpstream` (`src/server/fetch-upstream.ts`) is the one upstream
  fetch — manual redirects, per-hop SSRF guard, `Authorization`/`Cookie`/
  URL userinfo stripped when a hop changes origin or downgrades
  https→http, declared content-length refused pre-read. Request bodies
  capped at the edge in `index.ts` (`capRequestBody`: auth 2 MB, chat
  32 MB, tRPC 64 MB, browser transport 96 MB); base64 uploads
  length-checked pre-decode (`decodeBase64WithCap`). SSRF guard
  classifies embedded-IPv4 IPv6 forms (mapped/compatible/NAT64/6to4/
  Teredo) by the embedded address. Clipboard item combined cap 2 MB,
  list byte budget 8 MB; ACP terminal output limit clamped 1 KB–4 MB
  with byte-counted tail. Checks: `scripts/streaming-caps-smoke.ts`.

## Verification

- `bun run verify` before reporting done (`scripts/verify.ts`; `--quick`
  skips build + headless): docs presence/freshness, parity checkbox counts,
  format check, lint, typecheck, unit tests (`tests/unit/*.test.ts`,
  `bun run test`; pure libs — theme-stack, context-menu config, colour,
  spacing tokens, diagram parser, keychain crypto; always run incl.
  `--quick`), build, dead-code check (knip, config
  `knip.json`, baseline `knip-baseline.json` for intentional exports —
  new dead files/deps/exports fail, shrink baseline when items are deleted),
  smoke tests (`scripts/*-smoke.ts`),
  headless screenshot/DOM + flow tests (`scripts/e2e-flow.ts`,
  `bun run test:e2e`: sign in as `e2e-test@example.com`, open panels,
  settings change persists, terminal echo) when Chrome + dev server are
  available. Contract: `docs/plans/test-floor.md`; new pure lib gets a
  unit test file in the same change.
  Exit 1 on any failure; report failures honestly, never silently skip.
- CI (`.github/workflows/ci.yml`) runs `bun run verify -- --require-headless` (Postgres/API/dev-server/Chrome provisioning, e2e seeding; unit + e2e never skip) and surfaces typecheck/lint/format/dead-code (knip, `scripts/dead-code.ts`) as named jobs running identical package scripts; Verify + those four are required on `main`. Add/change checks in `scripts/verify.ts`, not YAML; never edit gates/baselines to pass. Releases (`.github/workflows/release.yml`): version = commit count, never resets; dispatch/tag builds Tauri client + Bun server macOS/Windows/Linux x64+arm64, checksums/notes/provenance, unsigned until signing secrets exist.
- Product requirements: `docs/PRD.md` — notes live in `.agents/notes/`, root `docs` symlinks there so `docs/…` resolves (git pathspecs need the real path); self-maintaining, update in the
  same change as feature work). Decisions: `docs/adr/` (new numbered ADR
  per decision, supersede don't rewrite).
- Headless browser testing: `~/workspace/tools/pwtest/` (playwright-core +
  chrome-headless-shell) against `http://127.0.0.1:5173`; screenshot and
  measure geometry for visual fixes instead of guessing. Signed-out session;
  never use Patrik's credentials — test account only.
- Verify health local and from Mac before reporting recovery:
  `curl -s http://127.0.0.1:5173/api/health`.

## Autonomy & gates (research applied 2026-12-27; plan: `docs/plans/autonomy.md`)
- Bottleneck is verification/integration: deterministic gates first, LLM review second, human only for irreversible risk.
- Risk tiers (`bun scripts/risk-tier.ts` on your change): 0 docs-only
  auto-merge, 1 ordinary (agent review + skim), 2 schema/auth/deps/
  >25 files (human deep review), 3 gates/CI/secrets/AGENTS/ADR/frozen
  tests (human-only decision, agent drafts). Never edit gates, CI,
  `tests/acceptance/` or baselines to make your own change pass.
- Heavy commands via semaphore: `bun scripts/heavy-gate.ts -- bun run
  typecheck` (max 2 concurrent; editing/reading unlimited).
- Branch model (Patrik 2026-12-27): `dev` = integration (live checkout
  runs `dev`), `main` = promotion only (PR dev -> main); NO other
  merges/commits to `main`. Worktrees branch off `dev`, merge into
  `dev`. ALL merges via GitHub PRs; `dev`+`main` protected (PR-merge
  only, no direct/force push/deletion, admins incl.; `main` requires
  green CI `Verify`; strict required checks: PR head contains current base tip (`Up to date with base` dev+main, CI auto-rebases conflict-free dev/main PRs + bot-pushes Biome formatting, `.agents/notes/plans/ci-up-to-date-branches.md`)). Every commit pushed at once
  (`bun scripts/github-push.ts`). Branch hygiene is automatic
  (Patrik 2026-12-28, never pile up again): `scripts/branch-hygiene.ts`
  runs every 30 min (GitHub workflow remote half + VM systemd timer
  local half, runner worktree pinned to `origin/dev`) — syncs
  local<->remote, deletes merged/ancestor/duplicate branches +
  clean worktrees, draft-PRs orphan tips, auto-merges ready PRs
  into `dev` (`hold`/`no-auto-merge` label opts out). Ready signal
  = PR ready-for-review; draft = WIP, never lands itself. WIP limit
  24 tips+dirty enforced in `scripts/dispatch.ts` (integration tasks
  exempt); one tip per stack — extending a stack deletes its ancestor
  branch/worktree, hygiene enforces within 30 min.
- Worktree-by-default (enforced): dispatch via
  `bun scripts/dispatch.ts <task>` (slot + worktree/branch off `dev` +
  `.slot.env`; no shared checkout). One agent = one slot/worktree/
  branch/port-block/schema. Direct `dev`/`main` commits blocked by
  `scripts/worktree-guard.ts` + `.githooks/pre-commit` (escape
  `DOCKFLOW_ALLOW_MAIN_COMMIT=1`). Integrate serially into `dev` via
  `bun scripts/merge-queue.ts <branch>`; release slot after merge.
- Never weaken tests to pass: no added skip/retry/timeout inflation
  (`bun scripts/ci-classify.ts <log> --diff <patch>` detects it).
  Every bug fix lands with a regression test; new pure lib gets unit +
  property tests where an invariant exists.
- Ratchets only shrink (`scripts/ratchets.ts`: any/as/suppressions, profile-identity branches (0), shell hardcoded colours/arbitrary-px, this file's line count — adding a rule means deleting/pruning
  elsewhere; rule added only after the same mistake twice); coverage
  floor only rises (`scripts/coverage-ratchet.ts`). Binding rules +
  gotchas only; architecture `docs/agents/architecture.md`, history
  `docs/CHANGELOG-AGENTS.md`.
- Strict-plus TS (`scripts/strict-plus.ts`, baseline
  `strict-plus-baseline.json`): error counts per flag
  (exactOptionalPropertyTypes / noUncheckedIndexedAccess) only shrink;
  a flag at zero gets enabled in `tsconfig.json` and leaves the
  baseline. `verbatimModuleSyntax` adopted 2026-12-27 (type imports).
- Nested per-area `AGENTS.md` (server/components/lib/panels/scripts/
  tests/.data/resourcepacks) add local gotchas only; this file stays binding.
- Task briefs use `docs/templates/task-brief.md` (owned/forbidden
  globs, done-command, risk tier, budget, stop rule). Evidence bundle
  on completion: diff stat, tests run, screenshots where visual.

## Themes / profiles

- Stacking themes (ADR-0024): profile = folder of JSONs in repo
  `.data/resourcepacks/<pack>/` (built-ins: languages/layouts/profiles/icons/{file,ui}/themes, files named per pack, multiple options each) or settings record + `.data/user-profiles/` mirror
  (user). Resolution defaults -> stack layers -> user overrides
  (diff vs stack base); only `THEME_MANAGED_KEYS` may be set by a layer.
  Settings per profile: snapshots, switch captures/restores, no leakage;
  manifest `extends` stacks parents first, `keybindings.json` is a layer kind.
  Icon packs/mappings/custom SVGs are settings layers (`icon-theme.ts`,
  `src/lib/icon-pack/` native + VS Code themes); dock/rail previews in Settings.
  Theme editor: structured control per var shape (shadow/font/enum/easing/
  filter/features/length-expression, raw escape) + where-used index
  (`scripts/theme-var-usage.ts`).
- A profile painting a light palette in both modes must pin the
  foreground vars too (`--card-foreground`, `--dock-foreground`, …),
  or dark-mode defaults render near-white on beige (windows-xp, fixed
  2026-12-28); every `--*` a profile sets is registered + has a CSS
  default (theme-drift gate), incl. stock `--min-target-size: 24px`.

## Maintenance log

Moved to `docs/CHANGELOG-AGENTS.md`; append there, not here.
`https://mac.taildbbf82.ts.net:8443` (Tailscale Serve). Public repo
`marius-patrik/DockFlow`; every commit pushes straight to GitHub (below).
Binaries in `~/workspace/tools/` (typst, pandoc, headless Chrome for tests).
- **TODO.md is the canonical todo list** (Patrik 2026-12-27 21:46, format 22:01):
  unnumbered sections (Urgent, Priority, Active, Backlog, Integration, Decisions, Infra, Done), numbered entries with stable globally-unique numbers (moves keep number, never reused), emojis on section headers only. Backlog order: Styling, Repository, God-files, Autonomy, Strict-plus, then rest. Every completion/merge/request/decision updates it same-change; todo answers read from it complete, no sample.
  immediately, then `bun scripts/github-push.ts` pushes the branch (the
  VM has no GitHub credentials; the script routes via the Mac mirror).
  Merges push too: merge-queue pushes `dev` + the merged branch;
  `main` is PR-protected, so it updates via promotion PR from `dev`.
  A failed push means not done — report it,
  never leave commits local-only silently. Never force-push.
  `appearance.animateIcons` toggle; respect reduced motion.
  placement align/distribute/arrange/arrays, 3D viewer scene/collision/
  simulation/posts, drawings, render/animation, electronics, customisation, accessibility/i18n, verification harness, documents/projects templates/library/properties/settings/recovery, versioning/branching/merge/reference-pins, collaboration, import STEP/IGES/DXF/SVG/STL/OBJ/PLY/3MF base features + standard parts, export STEP AP203/214/242 XCAF names/colours + IGES/STL/3MF/OBJ/glTF/USD/PLY, selection/batch, BOM/parameters/reports, viewport, sketch geometry (481). Custom LM solver pending.
- CI (`.github/workflows/ci.yml`, activates on first GitHub push) runs the
  actual `bun run verify` after checkout/Bun/cache/install and pinned
  Pandoc/Typst setup for the document smoke test. Do not duplicate checks
  in YAML; add/change checks in `scripts/verify.ts` so local and CI match.
- Product requirements: `docs/PRD.md` (self-maintaining, update in the
- Bottleneck is verification/integration, not generation: deterministic
  gates first, LLM review second, human only for irreversible risk.
- Heavy commands (full typecheck/build/e2e) go through the semaphore:
  `bun scripts/heavy-gate.ts -- bun run typecheck` (max 2 concurrent;
  editing/reading unlimited).
- Worktree-by-default (phase 2, enforced): coordinator dispatches via
  `bun scripts/dispatch.ts <task>` (slot + worktree/branch + `.slot.env`
  always; no shared-checkout mode). One agent = one slot/worktree/
  branch/port-block/schema. Direct commits on main are blocked by
  `scripts/worktree-guard.ts` + `.githooks/pre-commit`
  (`bun scripts/install-hooks.ts` once per clone; integration escape
  `DOCKFLOW_ALLOW_MAIN_COMMIT=1`). Integrate serially via
  `bun scripts/merge-queue.ts <branch>` (lock, clean-main check, fast
  gates); main stays green; release slot + remove worktree after merge.
  floor only rises (`scripts/coverage-ratchet.ts`, baseline
  `coverage-baseline.json`). This file
  holds binding rules + gotchas only; architecture reference is
  `docs/agents/architecture.md`, history `docs/CHANGELOG-AGENTS.md`.
no GitHub push without Patrik's instruction.
- **This codebase is entirely Percy's** (Patrik 2026-12-27): do anything to
- **No profile special cases** (Patrik 2026-12-27, hard rule): everything
- **`.agents/TODO.md` is the canonical todo list, symlinked at the repo root as `PLAN.md`** (Patrik 2026-12-27 21:46, format 22:01, moved 22:54):
- **Commit per atomic change** (Patrik 2026-12-27): every completed atomic
  change gets its own commit immediately; working tree stays clean between
  changes; commit messages state the change plainly.
  account (Percy-bridge rule) enables `database.showInternalTables`
  folders ship it as `context-menu.yaml`, a stackable theme layer) filters/
  Database target contracts (workspaces as tenant boundary, `nodes`
  identity + subtypes, RLS, JSONB versioning, generated migrations,
  outbox/jobs/audit, search projection, content-addressed blobs;
  slices DB-1…DB-12, decisions D1–D11): `docs/plans/database-contracts.md`
  (2026-12-28).
  `knip.json`, baseline `knip-baseline.yaml` for intentional exports —
  `strict-plus-baseline.yaml`): error counts per flag
- Stacking themes (ADR-0024): profile = folder of YAMLs in repo
  manifest `extends` stacks parents first, `keybindings.yaml` is a layer kind.
  Dockflow-owned repo config/data is YAML; tool-mandated JSON stays (yaml-swap.md).
- **TODO.md is the canonical todo list** (Patrik 2026-12-27 21:46, table format 22:07–22:09):
  one table, columns # | Item | Section | Priority | Active | Branch | Related artefacts | Status/counts. Priority is a shared rating across sections (P0 critical, P1 high, P2 normal, P3 later, — done); Active yes/no (Priority-track items are active); Branch names the carrying branch/worktree/agent slice or —; Related artefacts links plan/ADR/parity doc/branch per row. Numbers stable globally-unique (moves keep number, never reused), section emojis in the Section column. Backlog order: Styling, Repository, God-files, Autonomy, Strict-plus, then rest. Every completion/merge/request/decision updates it same-change; todo answers read from it complete, no sample.
Bun, React 19, TypeScript, Rsbuild, Tauri (scaffold; builds on Mac, no Rust
on VM), Dockview, i18next (EN/CS/SK), Zustand, PostgreSQL (plain, never
Supabase; embedded cluster, data `.postgres-data/`) + Drizzle, tRPC +
TanStack Query, Better Auth, Tailwind 4 + shadcn Base UI Nova, Biome,
Monaco, xterm.js (Bun PTY), Motion, Lucide Animated, Simple Icons, TanStack
Virtual/Table, React Flow + Dagre, simple-git + dugite, Octokit,
@vscode/ripgrep, @parcel/watcher, react-diff-view, mermaid, mysql2,
react-colorful, @dnd-kit, Vercel AI SDK + LiteLLM, ACP SDK, Scramjet,
Tiptap + Typst + pandoc, @noble/ciphers+hashes + otpauth + cbor-x.
Hairline UI `src/components/hairline/` (319/343), React Bits
`src/components/react-bits/` (242); vendor dirs lint-exempt. Binaries in
`~/workspace/tools/` (typst, pandoc, headless Chrome for tests).
  contract `docs/plans/global-toolbar.md`): `GlobalToolbar`, shell element
  `toolbar-actions`, movable in edit mode, overflow menu,
  `general.toolbarLabels`; when it is not visible every panel renders its
  own (`PanelToolbar`, `general.panelToolbar` auto|always|never).
  Contents: focused-target actions first (`useToolbarFocus` in
  `src/lib/toolbar-focus.ts`, one target, most recent identity wins,
  hidden while its panel is inactive, focused ids win dedupe), then the
  active panel's `actions`; status readouts are `status` contributions.
  Sidebars/composers/find bars/pagination/canvas palettes+inspectors are
  content and stay in-panel.
- **Context menu is target-aware** (`src/lib/context-target.ts`): elements
  declare `{...ctxAttrs('file', { path, name, label })}`; the owning
  component registers `useContextActions(['file'], target => …)` (null
  declines). Target actions top-level, panel contributions from the
  target's panel, secondary groups in submenus; built-in resolution
  tab/link/image/db-cell/terminal/editor/input/diagram/chrome/empty. No
  per-component `ContextMenu` wrappers for app targets. Right-clicking a
  `context-menu.json`, stackable) filters/renames/reorders/regroups hook
  actions per target type (`*` = everywhere; group = submenu, `primary`
  = top-level) and adds custom actions (command/panel/file/url/
  shell-in-terminal, `{path}`/`{name}`/`{label}`/`{href}`/`{src}`
  templates). Hook contributions remain the source; customization only
  transforms them. Built-in sections are ToolbarAction lists, stable ids
  sidebar content margin, tab strip inset/gap, omnibar internals;
  container AND per junction (Patrik 2026-12-27): card gap OR chrome
  padding, never both — chrome padding lives on the window side only,
  bar height = element height (`--chrome-element-height`, 24px floor)
  + 1x spacing, elements flush to the card-facing edge; icon pitch
  everywhere = button + 1x. Density scales element heights, never the
  spacing token. Ownership table: index.css "Shell spacing" block; live
  geometry probe (`src/lib/geometry-probe/`) measures junctions vs token.
- Motion/focus contract (`docs/plans/motion-and-focus.md`): durations/
  easings from `--motion-*` tokens only; `appearance.motion`
  reduced/off + OS query collapse durations app-wide and gate JS motion
  via `src/lib/motion-preference.ts`; one 2px `var(--ring)` keyboard ring
  everywhere; colour/opacity/transform transitions only, panel switches
- Parity: Sheet/Slide/Document (Office), KiCad PCB (531 items,
  `docs/parity/kicad.md`, contract `docs/plans/kicad-editor.md`, stack
  Clipper2/custom router/ngspice/three.js/OCCT, `kicad.*` auto-MCP,
  `scripts/kicad-smoke.ts`), Blender 3D (715, `docs/parity/blender.md`,
  `docs/plans/blender-editor.md`, server-side `src/lib/blender/`) and
  Fusion 360 CAD (720, `docs/parity/fusion360.md`,
  `docs/plans/fusion360-editor.md`, OCCT worker) — parity means every
  checklist box checked + verified; slice inventories live in the parity
  docs and changelog, not here.
- **Code quality (Patrik 2026-12-27, binding):** DRY; self-explanatory
  names (no vague `handle/process/do/getData/utils`); **one function per
  file, file named same as the function** (kebab-case); **no generic
  `utils`/`helpers`/`misc`/`common` files**; delete dead code. Exceptions:
  React component files, type-only files, constants/registries/schemas,
  barrel re-exports during migration, vendor/generated code. Existing
  multi-function files split incrementally per `docs/CODE-QUALITY.md` —
  never grow them.
## Database design (binding, research 2026-12-27; contract `docs/plans/database-design.md`)
- **One shared Postgres schema; tenant = workspace** (personal workspace per user + shared, one code path).
  Every tenant-owned row carries `workspace_id` NOT NULL, composite FKs `(workspace_id, id)`, per-tenant
  uniques, leading `(workspace_id, …)` indexes. App authorization primary; RLS defense-in-depth (`FORCE`,
  fail-closed per-transaction `SET LOCAL app.workspace_id` via one `withWorkspace` helper, non-owner
  `NOBYPASSRLS` app role, separate migrator role); cross-tenant RLS tests in CI; per-workspace export/erasure
  are tested jobs.
- **Desktop objects share one `nodes` identity table** (workspace, parent adjacency list, kind, name, owner,
  version, trash) + 1:1 subtype tables; shares/comments/versions/search FK to `nodes.id`. Polymorphic `(type,
  id)` references stay out (exclusive-arc CHECK only for few-kind subjects like shares). `nodes` stays narrow,
  no JSONB blobs on it.
- **Normalized columns** for filtered/joined/sorted/constrained fields; **`jsonb`** (never `json`) for sparse
  evolving app payloads (settings, layouts, editor/timeline state) with `schema_version`, Zod validation, size
  cap, hot keys promoted/generated + indexed. Integration test queries inside JSONB (Drizzle 0.45 + Bun.sql
  double-encode risk).
- **CRUD current state by default**; append-only logs only where history is the product (CRDT doc updates =
  snapshot + update log + compaction, chat, audit, outbox, named versions). Projections (search chunks,
  plaintext, sheet cells, unread counts) rebuild from source of truth. Presence is ephemeral, never persisted.
  Sheets store sparse cells by stable row/col keys; chat orders by per-conversation `seq` + read cursor on the
  participant row; git stays bare repos/packs, PG holds refs/metadata/permissions.
- **IDs/time/constraints:** UUIDv7 for user-visible/client-created entities, `bigint GENERATED ALWAYS AS
  IDENTITY` for internal append-only tables, sequential ids out of URLs; `timestamptz` for every instant
  (`withTimezone: true`, `updated_at` by trigger), optimistic `version` on editable rows; NOT
  NULL/CHECK/UNIQUE/EXCLUDE carry correctness, FK `ON DELETE` per relationship, index every FK, kind/status =
  `text` + CHECK, money integer minor units/`numeric`, `text` over `varchar(n)`, snake_case plural tables,
  schema files per domain in `src/db/`; SQLSTATE + constraint name map to API errors; idempotency keys on
  API/MCP mutations; cursor pagination, never OFFSET history.
- **Bytes in object storage** (content-addressed `blobs`, presigned URLs, derivatives as blobs via idempotent
  jobs), metadata in Postgres; `bytea` only for small CRDT snapshots. Soft delete only where trash/restore is a
  feature (`nodes`, partial unique/indexes `WHERE deleted_at IS NULL`, purge job); sessions/tokens/jobs/outbox
  hard-delete. Audit (same transaction, redacted) and user version history are separate; restore creates a new
  version.
- **Migrations:** Drizzle `generate` → review SQL → `migrate`; `push` local-dev only; expand–contract for
  breaking changes, `lock_timeout`, `CREATE INDEX CONCURRENTLY` as its own step, `NOT VALID` + validate, custom
  SQL for RLS/triggers/extensions, migrator advisory lock, backward-compatible with the previous release, tested
  from empty + previous snapshot; applied migrations never edited/reordered.
- **Realtime/scale/ops:** transactional outbox + `LISTEN/NOTIFY` wake-up poke (ids only, dedicated listener
  connection), consumers dedupe; search in Postgres first (`search_chunks` FTS + pgvector RRF, `pg_trgm`
  filenames, permission-filtered in-query); scale in measured order — indexes/queries → pooling (small pools,
  PgBouncer transaction mode, timeouts set) → cache/read replicas → partition huge append tables → shard by
  workspace last; PITR backups + scheduled restore drills, `pg_stat_statements` from day one, integration tests
  on real Postgres; API/MCP tokens hashed, scoped, workspace-bound, expiring, audited.
- Existing per-user JSONB tables migrate toward this when touched or in a planned expand–contract slice
  (contract § Current state); new tables follow it immediately.
  `readBodyWithCap`; `fetchUpstream` is the one upstream fetch (manual
  redirects, per-hop SSRF guard, credentials stripped on origin change/
  downgrade, declared content-length refused pre-read). Request bodies
  capped at the edge in `index.ts`; base64 length-checked pre-decode.
  SSRF guard classifies embedded-IPv4 IPv6 forms by the embedded address.
  Checks: `scripts/streaming-caps-smoke.ts`.
  skips build + headless): docs freshness, parity counts, format, lint,
  typecheck, unit tests (`tests/unit/*.test.ts`; new pure lib gets a test
  file same-change), build, dead-code (knip + baseline — new dead
  files/deps/exports fail, shrink baseline on deletion), smoke tests
  (`scripts/*-smoke.ts`), headless flow tests (`scripts/e2e-flow.ts`, test
  account `e2e-test@example.com` only) when Chrome + dev server available.
  Contract `docs/plans/test-floor.md`. Exit 1 on any failure; report
  failures honestly, never silently skip.
- CI (`.github/workflows/ci.yml`) runs the actual `bun run verify`; add/
  change checks in `scripts/verify.ts`, never duplicate them in YAML.
- Product requirements `docs/PRD.md`; notes in `.agents/notes/` (root
  `docs` symlinks there — git pathspecs need the real path); decisions in
  `docs/adr/` (new numbered ADR per decision, supersede don't rewrite).
- Headless browser testing: `~/workspace/tools/pwtest/` against
  `http://127.0.0.1:5173`; screenshot/measure geometry, never guess.
  Signed-out/test account only, never Patrik's credentials.
- Bottleneck is verification/integration: deterministic gates first, LLM
  review second, human only for irreversible risk. Risk tiers
  (`bun scripts/risk-tier.ts`): 0 docs-only auto-merge, 1 ordinary, 2
  schema/auth/deps/>25 files (human deep review), 3 gates/CI/secrets/
  AGENTS/ADR/frozen tests (human-only decision, agent drafts). Never edit
  gates, CI, `tests/acceptance/` or baselines to make your change pass.
- Heavy commands via semaphore: `bun scripts/heavy-gate.ts -- <cmd>`
  (max 2 concurrent; editing/reading unlimited).
- Branch model (Patrik 2026-12-27): `dev` integration (live checkout),
  `main` promotion only (PR dev -> main); worktrees branch off `dev`,
  merge into `dev`, ALL merges via GitHub PRs, both branches protected.
  Every commit pushed at once (`bun scripts/github-push.ts`).
- Worktree-by-default: dispatch via `bun scripts/dispatch.ts <task>`
  (slot + worktree/branch off `dev` + `.slot.env`); one agent = one slot/
  worktree/branch/port-block/schema. Direct `dev`/`main` commits blocked
  by `scripts/worktree-guard.ts` + `.githooks/pre-commit`. Integrate
  serially via `bun scripts/merge-queue.ts <branch>`; release slot after.
- Never weaken tests to pass (no added skip/retry/timeout inflation;
  `scripts/ci-classify.ts` detects it). Bug fix = regression test; new
  pure lib = unit + property tests where an invariant exists.
- Ratchets only shrink (`scripts/ratchets.ts`, incl. this file's line
  count — adding a rule means pruning elsewhere); coverage floor only
  rises. Binding rules + gotchas only here; architecture
- Strict-plus TS (`scripts/strict-plus.ts` + baseline): per-flag error
  counts only shrink; a flag at zero gets enabled in `tsconfig.json`.
- Nested per-area `AGENTS.md` add local gotchas only; this file stays
  binding. Task briefs: `docs/templates/task-brief.md`; evidence bundle
  on completion (diff stat, tests run, screenshots where visual).
- Stacking themes (ADR-0024): profile = folder of JSONs in
  `profiles/<id>/` (built-ins) or settings record + `data/profiles/`
  mirror (user); resolution defaults -> stack layers -> user overrides;
  only `THEME_MANAGED_KEYS` may be set by a layer. Settings snapshots per
  profile, switch captures/restores, no leakage; manifest `extends`
  stacks parents first, `keybindings.json` is a layer kind. Icon packs/
  mappings/custom SVGs are settings layers; theme editor has a structured
  control per var shape + where-used index (`scripts/theme-var-usage.ts`).
  A failed push means not done — report it, never leave commits
  local-only silently. Never force-push `main`/`dev`.
- Branch model (Patrik 2026-12-27 23:03): `dev` = integration,
  `main` = release/promotion only. Worktrees branch off `dev`. ALL
  merges go through GitHub PRs: slice branch -> PR -> `dev`, promotion
  PR `dev` -> `main`; no local merge into `dev`/`main` is final, no
  direct push to either. GitHub `main` + `dev` branch-protected:
  PR required, no force push, no deletion, admins included.
  merge-queue verifies the merged tree locally, pushes the branch,
  opens + merges the PR, then fast-forwards local `dev` to GitHub.
  contributions come only from a click inside that panel's content
  (`data-panel-id` ancestry, stamped by panel-registry) or its tab —
  never the active panel, so sidebar/chrome/dialog/layout-edit clicks
  show no panel menu; secondary groups stay in
  Per-scope `sections`/`hiddenSections`/`rootSections` order, hide and
  flatten menu sections (`resolveContextMenuSections`); clipboard always
  renders at root in every profile and cannot be hidden or demoted to a
  submenu (Patrik 2026-12-28) — a target's own cut/copy/paste replace the
  generic duplicates. Windows/macOS/VS Code `context-menu.json` layers
  replicate their native menus as data (contract
  `.agents/notes/plans/context-menu-profiles.md`).
  tests/profiles) add local gotchas only; this file stays binding.
  `profiles/<id>/` (built-ins) or settings record + `data/profiles/` mirror
- **`.agents/TODO.md` is the canonical todo list** (root `plan.md` symlinks to it; Patrik 21:46, format 22:01, moved 22:54):
  checklists in `docs/parity/` — parity means every box checked + verified. Document app includes code mode (former Code panel merged 2026-12-28; legacy `editor` tab/pin/start migrate, `editor:<path>` file tabs stay; contract `.agents/notes/plans/document-code-merge.md`).
- **TODO.md is the canonical todo list** (Patrik 2026-12-27 21:46/21:56): numbered sections, lettered entries, stable IDs (1a, 2b…; moves keep ID, never reused), emojis on section headers only, one Active + Decisions section. Every completion/merge/request/decision updates it same-change; todo answers read from it complete, no sample.
- Tab style = shape only; highlight style = active indication, consistent across the whole UI (enum setting); preview-tab label = `--tab-preview-*` vars.
- Office parity: Sheet (Excel), Slide (PowerPoint), Document (Word)
  KiCad PCB (`docs/parity/kicad.md`, contract `docs/plans/kicad-editor.md`;
  Clipper2, custom router, ngspice, three.js/OCCT), Blender 3D
  (`docs/parity/blender.md`, `docs/plans/blender-editor.md`, server-side
  `src/lib/blender/`) and Fusion 360 CAD (`docs/parity/fusion360.md`,
  `docs/plans/fusion360-editor.md`, OCCT worker; custom LM solver pending)
  likewise; slice detail lives in those docs, not here. All auto-MCP.
- Nested per-area `AGENTS.md` (server/components/lib/panels/scripts/tests/profiles) add local gotchas only; this file stays binding.
  Icon packs/mappings/custom SVGs are settings layers (`icon-theme.ts`, `src/lib/icon-pack/` native + VS Code themes); dock/rail previews in Settings. Theme editor: structured control per var shape (shadow/font/enum/easing/filter/features/length-expression, raw escape) + where-used index (`scripts/theme-var-usage.ts`).
Bun, React 19, TypeScript, Rsbuild, Tauri (scaffold; builds on Mac, no Rust on VM), Dockview, i18next (EN/CS/SK), Zustand, PostgreSQL (plain, never Supabase; embedded cluster, data `.postgres-data/`) + Drizzle, tRPC + TanStack Query, Better Auth, Tailwind 4 + shadcn Base UI Nova (33 ui primitives in use; toast/field are the Base UI forms), Biome, Monaco, xterm.js (Bun PTY), Motion, Lucide Animated (UI icons), Simple Icons (file/product icons), TanStack Virtual/Table, React Flow + Dagre, simple-git + dugite, Octokit, @vscode/ripgrep, @parcel/watcher, react-diff-view, mermaid, mysql2, react-colorful, @dnd-kit, Vercel AI SDK + LiteLLM gateway, ACP SDK, Scramjet (browser tab), Tiptap + Typst + pandoc (document tab), @noble/ciphers+hashes + otpauth + cbor-x (keychain). Hairline UI in `src/components/hairline/` (319/343; 24 Pro missing), React Bits in `src/components/react-bits/` (242). Vendor dirs lint-exempt. Binaries in `~/workspace/tools/` (typst, pandoc, headless Chrome for tests).
- **Record Patrik's Dockflow messages verbatim** (Patrik 2026-12-28):
  every Dockflow-related message appended same-turn to
  `.agents/requests/YYYY-MM-DD.md` (format + redaction rules in its
  README; skill `record_dockflow_requests`). Source of truth for asks.
  only, no direct/force push/deletion, admins incl.). Every commit
  pushed at once (`bun scripts/github-push.ts`); queue prepares PR.
every commit pushed straight to GitHub (Patrik 2026-12-27).
- Everything persists localStorage + Postgres per account ("data everywhere").
  placement align/distribute/arrange/arrays, 3D viewer scene/collision/STEP+VRML footprint models/presentation/enclosure (slice 41, plan `docs/plans/kicad-view3d-models.md`)/
glTF/VRML, symbol + footprint editors: wizards/checkers/pad arrays, SPICE simulation via ngspice 42 in ~/workspace/tools/ngspice, manufacturing outputs: fab presets/IPC-2581/ODB++/plots/drawings/job sets, import/export: Eagle/EasyEDA/gEDA/PADS/netlist + DXF/STEP/IDF/SVG with conversion reports, libraries/content manager, sandboxed Python scripting + plugins + headless CLI, customisation/keymaps/themes/accessibility, round-trip/verification harness, project lifecycle wizard/save/autosave/legacy/snapshots, schematic fields/variants/preset BOM, zones/keepouts/copper fill, board graphics/outline/dimensions/barcodes/tables/origins, schematic selection/find/block/inspector/history, schematic symbols chooser/multi-unit/De Morgan/properties/pin-table, schematic wiring routes/buses/labels/net colours, schematic hierarchy sheets/pins/project nets/intersheet refs, board sync forward/back annotation + cross-probing), `kicad.*` auto-MCP;
  stacks, curve/metaball/text/surface/lattice/empty/light/camera/speaker/volume/point-cloud objects, sculpt mode (30 brushes, stroke methods/jitter/lazy mouse, mask/face-sets/paint/hide/trim incl. lasso, filters, voxel remesh, dyntopo split/collapse, multires, radial/tile symmetry + lock), vertex/weight paint (blend modes, vertex groups, palettes), brush assets + texture-masked brushes + falloff/pressure curve editors + F modal sizing, UV unwrapping/editing (seam unfold, smart/projections/lightmap/follow-quads, island pack/edit, multiple maps, glTF TEXCOORD_0), materials (data-blocks/slots/face assignment, full Principled BSDF, library, preview, glTF KHR extensions), shader nodes (60+ catalogue, graph operators, deterministic evaluation driving Principled/viewport/glTF), image data-blocks + texture paint slots (generated/uploaded/packed images, channel layer stack, UV painting, glTF baseColorTexture), baking (14 types UV-space, BVH shadow/AO, selected-to-active/cage/UDIM, bake-all), shader node groups (typed interface, create-from-selection, nested flattening, JSON append/link), world + light shader nodes (world data-blocks/active world/mist, Background/Sky/volume, Light Path ray split, Emission/Light Falloff/IES node lights, viewport + bake environment), geometry nodes core (node-group data-blocks + geometryNodes modifier with exposed inputs, 56-node catalogue, point/face/instance fields, distribute/instance/realize, named attributes + spreadsheet + warnings), particles & hair core (per-object emitter/hair systems, seeded emission, Newtonian/keyed physics, children/kink, groom brushes, bake, convert curves/point-cloud)
  only, no direct/force push/deletion, admins incl.; strict required checks: PR head contains current base tip (`Up to date with base` dev+main, auto-update/rebase workflows, `docs/plans/ci-up-to-date-branches.md`). Every commit
  simulation/posts, drawings, render/animation, electronics, customisation, accessibility/i18n, verification harness, documents/projects templates/library/properties/settings/recovery, versioning/branching/merge/reference-pins, collaboration, import STEP/IGES/DXF/SVG/STL/OBJ/PLY/3MF base features + standard parts, export STEP AP203/214/242 XCAF names/colours + IGES/STL/3MF/OBJ/glTF/USD/PLY, selection/batch, BOM/parameters/reports, viewport, sketch geometry + hosts/roles/text/projection/dimensions/glyphs/inference, hole/thread + dress-up depth (522). Custom LM solver pending.
