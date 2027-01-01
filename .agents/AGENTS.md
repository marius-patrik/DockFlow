# AGENTS.md --- Dockflow

**Self-maintaining:** this file holds binding rules only; every agent
updates it in the same change when a rule, convention or gotcha changes,
replacing stale lines so it stays short, accurate and positive-only.
Product = `.agents/PRD.md`; the work list is defined once in
`.agents/skills/issue-planning.md` (GitHub issues + project
status; no plan file or requests directory exists); contracts =
`.agents/requirements/`; task brief template = `.agents/templates/`; skills =
`.agents/skills/`; agent definitions = `.agents/agents/`; decisions
and requirements live directly under `.agents/`, and
area notes live in `.agents/notes/`
(e.g. `.agents/notes/resourcepacks.md`) --- never as an `AGENTS.md`
inside a data/resource-pack folder. Secrets/personal data stay out.

## What this is

Dockflow: desktop-style web app for anyone (Tauri native shell in
`apps/native/`, never Electron; Rust CLI bootstrap in `apps/cli/` with
clap, Rust TUI bootstrap in `apps/tui/` with ratatui), AGPL-3.0-only
(`LICENSE`; dual licence later), public repo. Agents/dev run on a
development VM; the desktop host supervisor (`.dev/ops/desktop/`)
keeps API+DB auto-updating to `origin/dev` and does not serve the web
client — the native Tauri app is the client (Patrik, 2026-12-31).
Landing rules: § Landing.

## Stack

Bun, React 19, TypeScript, Rsbuild, Tauri (native builds need a Rust
toolchain; the agent VM has none), Dockview, i18next (EN/CS/SK),
Zustand, PostgreSQL (plain, never Supabase; embedded cluster, data
`.postgres-data/`) + Drizzle, tRPC + TanStack Query, Better Auth,
Tailwind 4 + shadcn Base UI Nova (toast/field are the Base UI forms),
Biome, Monaco, xterm.js (Bun PTY). Workspace packages:
`packages/client/` (`@dockflow/client`, the web client in
`packages/client/src/`) `packages/server/` (`@dockflow/server`, the API
server in `packages/server/src/`) and `packages/lib/` (`@dockflow/lib`,
shared contracts/facades; `@dockflow/lib/plugin` is the Cordis plugin
facade, `cordis` exact-pinned there only), Bun workspaces from the root
`package.json` with the isolated linker (`bunfig.toml`) --- that array
is the canonical membership, and the Dockerfile manifest COPY lines,
bun-deps cache paths, `knip.json` workspaces and typecheck shards
derive from it through `.dev/scripts/workspace-registry.ts`
(`bun run workspaces:generate` / `workspaces:check`; exemptions live
there with reasons, never hand-restate the list); cross-package
imports go through the package names (`@dockflow/client/lib/…`,
`@dockflow/server/db/…`, `@dockflow/server/trpc` type-only from the
client), never relative paths across the package boundary. Feature
libraries (icons, virtual/table, React Flow, git, mermaid, AI/ACP,
Scramjet, document, keychain) are declared in the owning package's
`package.json`. Vendor UI: Hairline
`packages/client/src/components/hairline/`, React Bits
`packages/client/src/components/react-bits/` (both lint-exempt).
Binaries in `~/workspace/tools/`. Dev-only trees live under `.dev/`:
`.dev/tests/`, `.dev/scripts/` (dev/CI tooling + host-admin exceptions)
and `.dev/ops/` (checkout deployment, not shipped); runtime code the
server spawns lives under `packages/server/src/` (`.dev/AGENTS.md`).

## Binding rules

- **This codebase is entirely the agents'**: do anything to make it
  better; never be scared to delete or rewrite anything. No legacy
  preservation for its own sake --- if a rewrite is cleaner, rewrite.
  The licence is bounded by the rules below: maintainer decisions
  (`.agents/skills/decision-asking.md`), the dead-code rule, and
  the branch-deletion rule (`.agents/skills/branch-and-stack.md`)
  still govern what may be deleted or decided without a go.

- **A dead-code finding is evidence something is unused, not an
  instruction to delete it.** Something can simply be removed when
  the requirements, the owning issue, and the code together clearly
  show it was replaced or never intended. Anything where that is
  not clear, especially tooling, quality gates, or a possible
  intended feature, gets asked about rather than deleted, because
  the alternative may be wiring it up properly. An unused
  mutation-testing dependency, for example, may be an intended gate
  that was never wired, and a dead-code check cannot tell that from
  dead weight.
- **Canonical definition** and **fix the root** are binding:
  see `.agents/skills/canonical-definition.md` and
  `.agents/skills/fix-the-root.md`.
- **One operating model**: the work list
  (`.agents/skills/issue-planning.md`), one branch one task,
  ready, and branch deletion
  (`.agents/skills/branch-and-stack.md`), landing by book PR
  (`.agents/skills/book-merge.md`, owned by the merge agent),
  issue status derivation
  (`.agents/skills/reconcile-issues.md`) and the decision
  protocol (`.agents/skills/decision-asking.md`) are each
  defined once in their skill and referenced, never restated,
  everywhere else. § Landing below is a pointer into that
  model, not a second definition.
- **Everything configurable**: ultracustomizable is the
  goal — every visual/behavioural value (theme vars, shell layout,
  keybindings, highlight/button/shadow styles, placements, sizes, motion)
  is user-configurable through the general customisation system (settings
  schema + theme registry), never hardcoded per surface. Consistency means
  one setting/token applied identically on every surface, not one fixed
  look: a style that only changes some surfaces, or a setting that changes
  nothing, is a dead-setting bug and gets fixed same-change. Never cut
  customisation for simplicity; make it consistent and discoverable.
- **No profile or person special cases** (hard rule; app is for anyone, no hardcoded assistant/owner identity — per-install config e.g. `DOCKFLOW_ASSISTANT_NAME`): everything
  goes through the customisation system; no profile gets special-case
  components or `if (profile === …)` branches. If a profile look (e.g.
  VS Code exact match, `.agents/requirements/vscode-profile.md`) needs something,
  add a general customisation option usable by all profiles.
- **Plan first, proper contracts, reconstructable requirements**:
  before building a feature/system, write the full plan, acceptance
  and progress in the owning GitHub issue (one task per issue) and
  the contract for the intended behaviour in
  `.agents/requirements/` (types, APIs, JSON schemas, hook
  interfaces, persistence, migration); build against both, and the
  implementing change updates the requirements to the implemented
  behaviour in the same change. Requirements are therefore neither
  future-only nor implemented-only: at any moment they state the
  intended system and mark what is implemented, so the repo can
  reconstruct the whole system — every panel, surface and system
  with its behaviour, parameters and defaults, invariants,
  settings and acceptance criteria enumerated as rows — from
  `.agents/requirements/` plus the PRD vision, without reading
  code or issues. That is what **reconstructable** means, and a
  requirements file that omits a surface, a parameter/default, an
  invariant or an acceptance criterion for behaviour it covers is
  incomplete, not merely brief. Every implemented panel and system
  has current requirements in `.agents/requirements/` (index
  `.agents/requirements/README.md`, coverage gate-tested against
  the panel registry), updated in the same change when reality
  changes; intended-but-unbuilt behaviour lives there too, marked
  as such, never only in an issue.
  Every block in
  a requirements file is an enumerable row with a stable `req:` id
  under the one canonical schema in `.dev/scripts/requirements-rows.ts`
  (generated `.agents/requirements/index.json`, gate `--check`); new
  rows get ids from its `--assign`, never by hand-renumbering. There is
  no plans or contracts directory. Architecture decisions live in
  `.agents/decisions/`.

- **Docs positive-only and always current**: PRD, AGENTS, README,
  notes and requirements state what the system is and does, with current facts
  and next actions. Past info that is useless now is removed, not kept:
  no changelogs, maintenance logs, dated one-off audit/review reports,
  raw evidence dumps or superseded sections in artefacts --- git history
  is the record. Stale/negative framing gets rewritten in the same
  change, never appended to. Agents apply this by judgement in the same
  change; no string-matching gate. Provenance belongs in decisions
  (`.agents/decisions/`), where supersession history is the record;
  product and status documents state current truth only.

- **dfconfig stays minimal and DRY; PR #886 does not merge.**
  DarkFactory configuration (`dfconfig`) is one canonical,
  minimal definition from which config and workflow copies
  derive; hand-maintained parallel config, duplicated workflow
  definitions and config that restates what the canonical
  definition already enumerates are defects, however convenient
  the copy. PR #886 (`feat(df): stage DarkFactory transition on
  dev`) must not merge — not as a book constituent, not
  piecemeal — until the maintainer explicitly lifts this rule;
  the DarkFactory transition proceeds as minimal dfconfig work
  bound to its owning issue instead. This bullet is the
  canonical home of the rule; the merge skill and PR template
  reference it, and an ADR records any change to it.

- **Entire app API as MCP**: AI features work by exposing the whole app
  API (tRPC procedures + panel actions) as an MCP server; agents get
  exactly human-level control through the same API, permissions and
  confirmation gates. No bespoke per-feature AI plumbing.

- **Final architecture first**: build the end-state architecture
  immediately (e.g. WebGPU renderer), never a throwaway interim that
  will be replaced.

- **Commit per atomic change, push straight to GitHub**: every completed
  atomic change gets its own commit immediately, then
  `bun .dev/scripts/github-push.ts` pushes the branch; working tree
  stays clean between changes. Failed push = not done. Landing: §
  Landing.

- **Production commercial grade**: Dockflow targets
  Anthropic/OpenAI-grade production quality in UX, polish, reliability,
  onboarding, error/empty/loading states, microcopy and accessibility.
  `.agents/requirements/ux.md` is the exhaustive prioritised checklist;
  forms never silently disable submit for invalid input (visible label,
  inline + summary errors, focus first invalid).

- **Consistent, polished, unified, powerful**: every surface follows the
  same systems (hooks, spacing token, highlight style, context targets,
  omnibar contributions); polish is a requirement, not a phase; unify
  duplicated implementations; prefer the powerful general mechanism over
  one-off features.

- **Form follows function.** **One Settings app**: Appearance and the
  Layout editor are sections/views inside the single `settings` panel
  (user-visible name **Preferences**), never separate panels; the
  canonical definition `packages/lib/src/settings-app.ts` enumerates
  its views once and navigation, omnibar, toolbar View menu and
  deep-link validation derive from it, gate-tested, nothing
  duplicated. Shared dialogs: in-app prompt/confirm + DatePicker,
  never native prompt/confirm/date/title.

- **No decorative window-control buttons**: the titlebar carries no
  close/minimise/maximise traffic-light or caption buttons in any
  profile --- they do nothing a web app can honour, and rebinding them
  to panel/sidebar actions is worse. Titlebar contributions come only
  through the shell-element/toolbar registries; tab-area layout controls
  are separate and stay. Judgement rule, no string gate.

- **Dependency choices** follow the decision protocol
  (`.agents/skills/decision-asking.md`): proposed with trade-offs,
  never picked unilaterally where the choice is a maintainer
  decision; inherent deps of an explicit "add all" install are
  execution, flagged not asked.

- Panels/apps are content-focused: **no secondary headers/toolbars
  inside panels**. Tools live in the titlebar via hook/contribution
  systems: toolbar registry (`packages/client/src/lib/toolbar.ts`),
  context-menu contributions, keybinding registry
  (`packages/client/src/lib/keybindings.ts`, rebindable, when-clauses
  over context keys, VS Code-format keybindings.json editor
  `packages/client/src/lib/keybindings-json/`), custom tooltips
  (`packages/client/src/components/Tip.tsx`, never native `title=`),
  omnibar contributions (`useOmnibarContribution`). Shell-aware
  defaults: `detectShellKind()` is the only Tauri probe;
  browser-reserved bindings carry a registry `webBinding` remap
  (Word align Mod+L/E/R/J native → Mod+Alt+Shift+L/E/R/J web; close-tab
  Mod+W native → Mod+Alt+W web, Mod+W still accepted where a browser
  delivers it), overrides win both shells. macOS Tauri menu is the
  standard menu minus predefined Close Window, so Cmd+W reaches the
  webview and closes the active tab, never the window; macOS terminal
  keeps Ctrl+W for the shell.

- **One global toolbar for every tab** (ADR-0026, contract
  `.agents/requirements/global-toolbar.md`): `GlobalToolbar` component,
  shell element `toolbar-actions`, titlebar right in profiles
  (shell-layout v3 migration appends it once to saved layouts), movable
  in edit mode, overflow menu, `general.toolbarLabels`
  icons\|icons-labels. Default Dockflow layout shows the titlebar (
  Appearance `appearance.*Visible` switches mirror hiddenRegions,
  profiles set them as data), sidebar toggle at status bar's right edge;
  whenever the global toolbar is not visible every panel renders its own
  toolbar (`PanelToolbar`, `general.panelToolbar` auto\|always\|never,
  `--panel-toolbar-*` vars). Contents = focused-target actions first
  (`useToolbarFocus({panelId,key,type,label,actions})` in
  `packages/client/src/lib/toolbar-focus.ts`, registered by the
  component owning selection state; one target, most recent identity
  wins, hidden while its panel is inactive, focused ids win dedupe),
  then the active panel's `actions`. Status readouts are `status`
  contributions. Sidebars/composers/find bars/pagination/canvas
  palettes+inspectors are content and stay in-panel. No app renders its
  own toolbar row: tools register as contributions; the toolbar is
  configurable (placement, labels, per-action hide/order) and
  `general.panelToolbar` auto gives apps their own only when the global
  toolbar is not placed/visible. App search inputs are a separate
  preference (`general.appSearchInputs` auto\|always\|never,
  `useAppSearchInputVisible`): always = omnibar and app inputs both.
  Dockflow layout: titlebar menubar, repo selector, separator, omnibar
  (location selector + chevron inside it,
  `general.omnibarLocationSelector`), global toolbar, version, layout
  controls; host selector in the account menu (sidebar bottom),
  placeable as a shell element instead.

- **Context menu is target-aware**
  (`packages/client/src/lib/context-target.ts`): actions depend on WHAT
  was clicked, not just the active panel. Elements declare
  `{...ctxAttrs('file', { path, name, label })}` (`data-ctx-type` +
  payload); the owning component registers
  `useContextActions(['file'], target => …)` (return null to decline).
  Target actions render top-level; panel contributions come from the
  target's panel; secondary groups stay in submenus. Built-in
  resolution: tab/link/image/db-cell/terminal/editor/ input/diagram
  node+edge/chrome/empty. No per-component `ContextMenu` wrappers for
  app targets --- register a provider instead. Right-clicking a
  non-active tab acts on that tab (by-id ops in
  `packages/client/src/lib/layout.ts`).

- **Context menu fully customizable** (canonical registry
  `packages/lib/src/context-menu-registry.ts`: sections, per-context
  section order, groups/group order, Explorer file/folder defaults ---
  GlobalContextMenu, Explorer grouping, the settings catalogue and the
  Dockflow profile `context-menu.yaml` all derive from it, sync-tested;
  config layer `packages/lib/src/context-menu-config.ts`, client shim
  `packages/client/src/lib/context-menu-config.ts`; menu width from
  `--context-menu-min-width`/`--context-menu-max-width` theme tokens):
  `general.contextMenu` JSON layer (profiles ship `context-menu.yaml`, a
  stackable theme layer) filters/renames/reorders/regroups hook actions
  per target type (`*` = everywhere; group = submenu, `primary` =
  top-level; submenu order/renames too) and adds custom actions
  (command/panel/file/url/shell-in-terminal,
  `{path}`/`{name}`/`{label}`/ `{href}`/`{src}` templates). Hook
  contributions are the source; customization only transforms them.
  Built-in sections have stable ids (`clipboard.*`, `window.*`,
  `layout.*`, `view.*`, `app.*`, `tab.*`); per-scope
  `sections`/`hiddenSections`/ `rootSections` order, hide and flatten
  them (`resolveContextMenuSections`). Clipboard always renders at root
  in every profile, never hidden/demoted --- a target's own
  cut/copy/paste replace the generic duplicates. Panel contributions
  come only from a click inside that panel's content (`data-panel-id`
  ancestry) or its tab, never the active panel.

- Apps may have their own sidebars, consistent with the main sidebar.

- Everything persists localStorage + Postgres per account ("data
  everywhere"); DB contract `.agents/requirements/database-design.md`
  (owner-scoped + FK-indexed tables enforced by
  `.dev/scripts/db-audit.ts`, UUIDv7 for new user-visible tables via
  UUIDv7 primary keys (legacy serial PKs are defects to migrate), jsonb
  payloads + promoted columns). App tables live one-per-file in
  `packages/server/src/db/tables/` (re-exported by
  `packages/server/src/db/schema.ts`); checked-in migrations live under
  the server in `packages/server/src/db/migrations/`
  (`drizzle.config.ts` `out`, shipped in the server archive as
  `db/migrations/`); db-audit, db-migrations and db-uuidv7 scanners all
  include `packages/server/src/db/tables/*.ts` --- a scanner that only
  reads `*-schema.ts` silently drops tables. Workspace invites
  (`workspace_invites`): hashed single-use expiring tokens, owner/admin
  issue, admin invites member-only, never grants owner.

- Save via File menu / Cmd+S. One account control only (sidebar footer);
  saved popouts restore as floating windows.

- Unified chrome: sidebar/titlebar/statusbar one shell surface, no
  borders between them, main area rounded inset card, **one uniform gap
  on all sides** (titlebar, statusbar, sidebar, secondary panel, window
  edges).

- Shell spacing single-source: `--shell-spacing` (= `--main-gap`,
  snapped even px) governs card gaps, bar padding/element
  margins/sibling gaps, sidebar content margin, tab strip inset/gap and
  omnibar internals; `--tab-spacing` = 1.5x is the one documented
  multiple. One owner per container AND per junction (spacings must
  match everywhere; main-card margin + chrome padding stacked to 2x at
  every junction): card gap OR chrome padding, never both. Chrome
  padding lives on the window side only --- bar height = element height
  (`--chrome-element-height`, density small-control snapped to px, 24px
  floor) + 1x spacing, elements flush to the card-facing edge; sidebar
  column padding window side 1x / card side 0; collapsed rail width =
  button + 1x; icon pitch everywhere = button + 1x (region, menu,
  toolbar, pinned, menubar gaps all 1x). Tab bar inside the card keeps
  element + 2x. Theme-editor titlebar/statusbar height vars no longer
  size the bars. Density scales element heights, never the spacing
  token. Ownership table: index.css "Shell spacing" block; live geometry
  probe (edit-mode toggle, `packages/client/src/lib/geometry-probe/`)
  measures junctions vs the token, and verify's headless section asserts
  it per built-in profile (`.dev/scripts/geometry-probe-headless.ts`,
  screenshot per profile).

- Tab style = shape only; highlight style = active indication,
  consistent across the whole UI (enum setting); preview-tab label =
  `--tab-preview-*` vars. One highlight token: every
  active/selected/highlighted surface (tab, sidebar, menu, command,
  segmented, activity, group, status) defaults to
  `--highlight-fill`/`--highlight-foreground` (hover = 10% highlight
  mix); no surface-specific active background, bar or solid pill (gates
  `.dev/tests/unit/highlight-token.test.ts` registry vars +
  `.dev/scripts/highlight-surfaces.ts --gate` surface tranches).

- One radius system: `--radius` (Shape, theme editor) is the single
  canonical corner radius; the `--radius-xs/sm/md/lg/xl/2xl/3xl/4xl/full`
  scale and every surface radius token derive from it by default
  (explicit profile/editor pins win; flush surfaces stay square).
  Bare Tailwind `rounded` is rebound to `--radius-sm` in index.css;
  controls use `--input-radius`/`--button-radius`, list/highlight
  rows the concentric or `--radius-md` step (gate
  `.dev/tests/unit/radius-system.test.ts`).

- One button system: every app button is the canonical `Button`
  (`packages/client/src/components/ui/button.tsx`, variants
  default/outline/secondary/ ghost/destructive/link/row/plain,
  `--button-radius`); raw `<button>` outside vendor dirs is zero (gate
  `.dev/tests/unit/raw-buttons.test.ts`). `plain` + `size="none"` is for
  cards/tiles/rows/canvas controls whose form is not button chrome;
  layout stays in className.

- Discoverability (UX §2): visible tab-group "+" menu, command palette
  and context View → Panels all enumerate `panelCatalogueIds()`
  (`packages/client/src/lib/discoverability/`); the MRU switcher lists
  open panels plus closed file/agent/table/site recents with favourites
  first (`packages/client/src/lib/switcher/`, tables/sites recorded at
  `requestDbTable` / `openBrowserTab`, private tabs never record).

- Tab pill spacing: equal gaps edge→icon→text→close→edge; solid button
  variables, no alpha tints; radius = button radius, not fully rounded.

- Animated icons everywhere an equivalent exists (`AnimatedIcon.tsx`);
  `appearance.animateIcons` toggle; respect reduced motion. Every
  default panel icon name resolves in BOTH animated+static packs
  (`panel-icons.tsx`, gate `.dev/tests/unit/panel-icons.test.ts`) --- a
  missing name renders undefined and crashes the shell. Icon sizes:
  exactly three shared tokens (`--icon-size-sm`/`--icon-size`/
  `--icon-size-lg`, adjustable, gate
  `.dev/tests/unit/icon-size-tokens.test.ts`). The general repository
  glyph is `folder-git`, registered once in `panel-icons.tsx` (both
  packs + codicon `repo`): the repository panel default and sidebar
  Repository view point at it, and `RepoIcon` renders the same
  FolderGit2 glyph token-sized (plugin boundary: no client import),
  so icon theme pack/mapping/colour/size govern them uniformly; the
  GitHub brand glyph is only for specifically-GitHub surfaces (rows,
  accounts, connect) and explicit icon-theme mappings.

- Standards: fail-closed, no silent no-ops; honest not-done,
  live-verified before claiming done; positive tests (§ Verification);
  code merges 3-way, union for append-only files only, never line-dedupe
  code (§ Landing); server-authoritative human/agent parity;
  keyboard-dense; plain PostgreSQL; canonical source projections.
  Configurability, dead settings and icon sizes: rules above. Theme and
  responsive layout are user/design choices (defaults adjustable via
  settings/theme vars, gate `.dev/tests/unit/standards-audit.test.ts`);
  the desktop-style app is responsive without being mobile-first, and no
  grayscale/no-purple palette is imposed. No page titles (`<h1>` in app
  surfaces), one shell sidebar. The user-visible name for chat is
  **Agent**.

- Motion/focus contract (`.agents/requirements/motion-and-focus.md`):
  durations/easings from `--motion-*` tokens only; `appearance.motion`
  (system/full/reduced/off, theme-managed) stamps `html[data-motion]`;
  reduced/off + OS query collapse all durations app-wide and gate JS
  motion (dock magnification, icons) via
  `packages/client/src/lib/motion-preference.ts` (`useReducedMotion`); one 2px `var(--ring)` keyboard ring
  everywhere (global `:focus-visible` fallback in index.css);
  colour/opacity/transform transitions only, panel switches instant. UX
  foundations (`packages/client/src/ux-foundations.css`): pressed
  feedback, concentric radii, pixel-snapped hairlines
  (`packages/client/src/lib/pixel-snap/`), touch/density reaching panel
  controls (audit `.dev/scripts/density-audit.ts --strict`, 0 bypasses),
  `--border-width` hairline as sole 1px owner
  (border/divide/ring/outline + hardcoded CSS sites), elevation tokens
  as sole shadow owner, colour-vision presets, scheduled theme switch
  and editor/terminal font picker --- gate
  `.dev/tests/unit/ux-foundations.test.ts`.

- react-colorful picker everywhere colours are edited (the one colour
  input). Files/Source Control tab and sidebar views share unified
  components.

- Secrets stay out of chat: per-user API keys live in Keychain,
  encrypted per user; `.env` holds server secrets only and `.env` files
  are 403 via file APIs (except `.env.example`).

- **Everything through the server, client frontend only** (entire app):
  formula calc, file parsing/conversion/export, search, git, DB, AI,
  browser proxy, rendering heavy work on the server; client renders UI,
  sends edits, receives results/diffs. Exceptions by design: keychain
  vault crypto (client-side, zero-knowledge) and UI state.

- Parity: Sheet/Slide/Document (Office), Database, KiCad PCB, Blender
  3D, Fusion 360 CAD --- implemented requirements and checklists in
  `.agents/requirements/` (`kicad-editor`, `blender-editor`,
  `fusion360-editor`), inventories in
  `.agents/requirements/parity-status.md` (parity work is labelled and prioritised on its issues like
  any other work; status is derived in
  `.agents/skills/reconcile-issues.md`, never a parity section).
  Parity means every
  checklist box checked + verified. KiCad stack Clipper2/custom
  router/ngspice/three.js/OCCT, `kicad.*` auto-MCP,
  `.dev/scripts/kicad-smoke.ts`; Blender server-side
  `packages/client/src/lib/blender/`; Fusion OCCT worker. Document
  includes code mode + content controls (module requirements
  `document-code-merge.md`, `document-content-controls.md` in
  `.agents/requirements/`).

- **Record the maintainer's requests as issues, not files** —
  canonical: [record-requests skill](skills/record-requests.md).

- Dockflow-owned repo config/data is YAML (profile layers ship
  `context-menu.yaml`/`keybindings.yaml`); tool-mandated JSON stays
  (`.agents/requirements/yaml-swap.md`).

## Performance (lag/input latency first, load second)

Measure and report real numbers (`.dev/scripts/latency-check.ts`
medians/frame gaps/CLS, initial bundle sizes in `bun run verify`); no
budgets: § Autonomy & gates. Every planned latency sample must be
observed --- a missing target, an unmounted shell, a panel host that did
not render selected, or a keystroke that never applied fails the
measurement instead of shrinking the median
(`.dev/scripts/summarise-latency-samples.ts`). Headless geometry asserts
shell spacing per profile (junctions on the token, main-card inset, dock
offset, rail pitch; `.dev/scripts/geometry-probe-headless.ts`) and the
e2e flow asserts every panel renders from its own host, never from its
title in the shell (`.dev/scripts/e2e-panels.ts`, `panelRenderVerdict`).
Panel open is instant from idle-prefetched chunk, skeleton immediately
otherwise; shell interactive fast. Heavy editors stay out of the initial
chunk (architectural zero, gated).

- **Dragging writes DOM per frame, commits once**: every drag
  (windows/tabs/splitters via Dockview, rails, panel sidebars, floating
  omnibar, lists) goes through
  `packages/client/src/lib/drag/begin-pointer-drag.ts` --- pointer
  capture, rAF-coalesced moves writing transform/CSS-var/width straight
  to the DOM, one settings/state/persist commit on release,
  `html[data-dragging]` dropping transitions/backdrop-blur/iframe
  hit-tests. Never `updateSettingsValues`, `setState`, or localStorage
  per pointermove; Dockview layout-change sync is rAF-coalesced in
  `layout/blob.ts`.

- **Interaction latency beats load time.** Shell re-renders stay off the
  keystroke path: subscriptions are per-key/per-slice (`useSetting`
  snapshots the value, Zustand selectors select primitives), list rows
  memoized (chat messages), server search debounced, typing state local.

- **No heavy imports in the shell.** Panels, dialogs and palette are
  `lazy()` + idle-prefetched (`prefetchPanelsOnIdle` in
  `packages/client/src/lib/layout.ts`);
  Monaco/mermaid/pdf/tiptap/xyflow/xterm/scramjet live only in panel
  chunks, their CSS imported by the panel, never index.css.

- **Barrel imports are guilty until proven tree-shaken.**`simple-icons`
  pulls its whole icon set --- use the
  `packages/client/src/lib/brand-icons.ts` subset (gate
  `.dev/tests/unit/brand-icons-subset.test.ts`). `lucide-animated` is a
  ~1.4 MB barrel rspack will not tree-shake (`sideEffects:false` proved
  ineffective 2026-12-28: 437/440 icons retained) --- rsbuild.config.ts
  generates a used-icons subset from packages/ + plugins/ imports and
  aliases it over the package (`.dev/scripts/animated-icon-subset.ts`,
  gate `.dev/tests/unit/animated-icon-subset.test.ts`); a new animated
  icon needs a dev restart. Check any new icon/component library the
  same way before adopting.

- **Tailwind scans vendor dirs by default** --- hairline/react-bits are
  `@source not` in index.css with explicit `@source` lines for used
  hairline components; add a line when adopting another (gate
  `.dev/tests/unit/tailwind-vendor-source.test.ts`: reachable
  class-bearing vendor files and explicit `@source` lines stay in sync).

- Query defaults: staleTime 30 s, no refetch-on-focus; live surfaces opt
  in explicitly. Server does processing (rule above); client echoes
  optimistically and reconciles diffs.

- Dev: Rsbuild eager-compiles panel chunks at start
  (`lazyCompilation: false`, tabs open instantly) + `buildCache` (config
  change needs dev restart). Measure headlessly
  (`~/workspace/tools/pwtest/perf.mjs`) before/after; report numbers,
  not vibes.

## Gotchas

Architecture reference detail: `.agents/requirements/architecture.md`
(update same-change); this file holds binding rules + gotchas.

Full list with mechanisms: `.agents/requirements/gotchas.md` --- load it
before touching shell layout, settings, floating windows, Scramjet,
terminal, or server guards; add new gotchas there same-change. The
binding cores that stay here:

- **Path/SSRF guards are shared, never re-implemented per panel:**
  `packages/server/src/workspace-path.ts` (requested + symlink-resolved
  targets, `.env*` refused) and `packages/server/src/upstream-url.ts`
  (per-hop SSRF policy) are the only implementations; wisp-js options
  stay fixed strict; terminal PTY env is an allowlist; `data/`, `.git/`,
  `.postgres-data/` are refused + hidden; built-in DB internal tables
  stay hidden unless the owner enables `database.showInternalTables`;
  read-only SQL is single-statement engine-enforced on every engine.
  Checks: `.dev/scripts/security-smoke.ts`.

- **Caps before buffering, one upstream fetch:** every server body read
  goes through `readBodyWithCap`; `fetchUpstream`
  (`packages/server/src/fetch-upstream.ts`) is the one upstream fetch
  (manual redirects, per-hop SSRF guard, credentials stripped on origin
  change/ downgrade, declared content-length refused pre-read;
  direct-fetch bypasses held at zero by
  `.dev/tests/unit/upstream-fetch-gate.test.ts`); request bodies capped
  at the edge; base64 length-checked pre-decode. Checks:
  `.dev/scripts/streaming-caps-smoke.ts`.

- `<p>` phrasing only: AnimatedIcon/HoverAnimatedIcon/ui/skeleton in
  `<p>` = hydration error (lucide-animated renders `<div><svg/></div>`);
  icon+text rows are `<div>`. Gate: `.dev/tests/unit/p-nesting.test.ts`.

- systemd services inherit no proxy and no HOME: units pin the egress
  proxy + `HOME`/tool paths, `.dev/ops/ensure-stack.sh` syncs units to
  /etc. The VM serving stack stays stopped --- the configured serving
  host serves the live client (§ What this is); agents stay on the VM.
  Settings schema is `settings.yaml` only. Base UI variants are
  `data-horizontal:`; cmdk uses `data-[selected=true]`.

## Verification

- `bun run verify` before reporting done (`.dev/scripts/verify.ts`;
  `--quick` skips build + headless): docs presence, parity checkbox
  counts, format, lint, typecheck, unit tests, build, dead-code check
  (knip, `knip.json`; zero dead files/deps/exports), smoke tests
  (smoke lane derived by `.dev/scripts/smoke-registry.ts`, app run in
  a container in CI), headless
  screenshot/DOM + flow tests (`.dev/scripts/e2e-flow.ts`,
  `bun run test:e2e`) when Chrome + dev server are available. Contract:
  `.agents/requirements/test-floor.md`. Exit 1 on any failure; report
  failures honestly, never silently skip. Test-local rules:
  `.dev/tests/AGENTS.md`; script-local rules: `.dev/scripts/AGENTS.md`.

- **Preflight before every push:**`bun run preflight` (changed-files
  format/lint vs `origin/dev`, seconds) so CI never finds format/lint
  failures; `.githooks/pre-commit` runs it on staged files
  (`DOCKFLOW_NO_PREFLIGHT=1` opts out) and `.githooks/pre-push` +
  `github-push` enforce it on push, explicit skip only.
  `bun run typecheck` locally is sharded+incremental, same
  coverage/options (`.dev/scripts/typecheck.ts`); CI/full runs the
  single program.

- CI (`.github/workflows/ci.yml`) shards `.dev/scripts/verify.ts`
  sections (`.dev/scripts/verify-shards.ts` partition, unit-tested:
  every section exactly once) across parallel
  docs/static-tests/build/headless jobs (`--shard=…`, headless
  `--require-headless`, Postgres/API/dev-server/Chrome only there) plus
  named Typecheck/Lint/Format/Dead code jobs running the identical
  package scripts. The smoke suite runs exactly once in CI inside the
  app image (`smoke-container` job, root `Dockerfile`); the build shard
  only builds (host smokes run in a full local verify). The `Verify`
  aggregator (`.dev/scripts/verify-aggregator.ts`, unit-tested) needs
  every shard, named job and `smoke-container`, so a container smoke
  failure fails Verify. Full CI runs on every non-draft PR to `dev`/`main` and on
  `dev`/`main` pushes; draft PRs run no CI, which is why the
  ready flag is set only to prove the exact head (ready
  definition: `.agents/skills/branch-and-stack.md`). Verify + Typecheck/Lint/Format/Dead code + Up-to-date
  are required on `main` and on PRs to `dev` (§ Landing).
  Docs-only (all-Markdown,
  `.dev/scripts/ci-changes.ts`, fail-safe to full CI) runs only the
  dependency-free docs shard + aggregator; named checks are explicit
  jobs, never a matrix (a skipped matrix never expands, so required
  names would not report). PR runs cancel superseded pushes;
  `dev`/`main` pushes queue. Add/change checks in
  `.dev/scripts/verify.ts`, never workflow YAML; never edit gates to
  pass.

- **Screenshots for any UI change:** exactly one canonical
  screenshot per surface lives in the repo at
  `.dev/screenshots/<surface-id>.png`, replaced in place (old
  capture overwritten, never archived; no separate screenshots
  branch), gated by `.dev/scripts/screenshots-gate.ts`. That
  path is the only screenshot home: PR bodies, reviews and task
  briefs name the surface id and that path, never "attached"
  screenshots as the record. Capture the changed surfaces
  (headless, `~/workspace/tools/pwtest/` against
  `http://127.0.0.1:5173`, test account only, never a real
  user's credentials); `.github/workflows/pr-screenshots.yml`
  plans surfaces from the diff (`.dev/scripts/pr-screenshots.ts
  --plan`, capped, omitted named), captures as the e2e account,
  replaces the canonical file on the PR branch and upserts an
  inline-image comment for same-repo heads (forks
  artifact-only). Ordering against exact-head CI: a screenshot
  commit moves the head, so it lands before the exact-head CI
  run that makes the PR ready, or CI re-runs on the new head —
  a PR is never ready on a head whose canonical screenshots
  were replaced after its green run. Screenshots reviewed is
  part of ready (`.agents/skills/branch-and-stack.md`); a UI PR
  without current canonical screenshots, or with them
  unreviewed, is not ready. Drafts and non-UI changes skip
  capture, so a draft turning ready captures first. A surface
  with no canonical screenshot yet is always planned, so the
  set completes itself. The maintainer reviews judgement, not
  click-throughs: error hunting is automated
  (e2e/visual/headless gates). Measure geometry instead of
  guessing.

- **Gates: mechanism where mechanical, judgement where semantic.** A
  gate/test may check parse/types, zero-defect counts, duplicates,
  links, registry↔︎CSS sync, structural attributes, and behaviour through
  the real API. It never hardcodes semantic strings --- banned
  phrases/values, exact wording, headings, theme values, or
  source-snippet pins (`toContain` on implementation text). Semantic
  rules (positive-only artefacts, quality, design intent) live here with
  a proper definition, are briefed to every agent, applied by judgement
  in the same change, reviewed on the diff, and audited periodically by
  reading. Replace a pin with a behavioural/property test or a general
  scanner, or delete it and let the rule + review carry it. A scanner
  that walks the tree checking a structural property (e.g. no
  lucide-react component receives `animateOnHover` in JSX) is mechanism;
  pinning the exact source lines that implement a fix is not.
  Merge-artefacts gate (`.dev/scripts/merge-artefacts-code.ts`) catches
  fused duplicate TS declarations/imports/exports/object
  keys/methods/cases, duplicate YAML/TOML keys, malformed generated-index rows and
  repeated adjacent blocks.

- **Tests prove what the app does:** a test asserts a positive
  behaviour/outcome through the real API --- the value returned, state
  reached, output produced, error raised for bad input. It never asserts
  mere absence (`not.toContain`/`not.toHaveProperty`, count-0 for a
  removed thing, banned-string/regex pins). Removing a feature deletes
  its code and its tests; the rule + diff review carry "it stays gone".
  Where absence is the behaviour (filtering, redaction, escaping,
  rejection), assert the exact positive result --- the exact set kept,
  the exact redacted/escaped output, the specific error. Null/empty
  results (`toBeNull`, `toEqual([])`) are positive outcomes for
  parsers/filters and stay. Every bug fix lands with a regression test;
  new pure lib gets unit + property tests where an invariant exists
  (`.dev/tests/AGENTS.md`).

- Releases (`.github/workflows/release.yml`): version is semver whose
  parts sum to the total commit count, only adding, never resetting
  (commit 6347 can be 3.6340.4); major increments on `main` promotion,
  `dev` merges choose minor or patch by PR tag. Dispatch/tag builds
  Tauri client + Bun server macOS/Windows/Linux x64+arm64,
  checksums/notes/provenance, unsigned until signing secrets exist
  (empty signing env must be unset, or Tauri codesigns with identity
  ""); macOS arm64 client cross-compiles on the Intel runner.

- Decisions: `.agents/decisions/` (new numbered ADR per decision,
  supersede don't rewrite). Verify health locally and on the serving
  host before reporting recovery:
  `curl -s http://127.0.0.1:5173/api/health`.

## Landing

The landing model is defined once in
`.agents/skills/book-merge.md` with the branch, ready and
deletion rules in `.agents/skills/branch-and-stack.md`. This
section records only the branch-protection and capacity facts
those skills assume; it does not restate the model.

- **Branches:** `dev` = integration, landed only by PR (the
  task's own PR or one book PR; no direct pushes, no integrator
  or land-queue direct-push batches); `main` = promotion only
  (PR `dev` -> `main` on demand, strict up-to-date + full
  required checks, admins incl.; no other merges to `main`).
  PRs to `dev` carry the required checks (Verify, Typecheck,
  Lint, Format, Dead code, Up to date with base);
  force-push/deletion of `dev`/`main` blocked, admins incl.
  (`.dev/scripts/branch-protection.ts --apply` encodes both
  branches). External contributions merge only with the
  maintainer's approval and are never auto-merged.
- **Tasks** are worktree branches off `dev`, one branch one
  task, dispatched with an exclusive write scope per track
  (slot + worktree/branch; no shared checkout). Dependent
  unfinished work is a draft branch off its parent and
  collapses into the book when finished; there are no native
  PR stacks. Direct `dev`/`main` commits are blocked by
  `.dev/scripts/worktree-guard.ts` + `.githooks/pre-commit`
  (escape `DOCKFLOW_ALLOW_MAIN_COMMIT=1`).
- **Capacity** is dynamic, stated in role terms only, never
  partitioned by named person: as many parallel tracks as
  measured machine headroom and the landing rate sustain,
  bounded by the WIP cap in `.dev/scripts/dispatch.ts` — that
  cap is the one canonical capacity value, read from there,
  not restated as a number in prose. Max efficiency is rows
  closed per hour at high first-pass landing, never agent
  count; a new task starts only when unmerged work is under
  the cap, and a finished slot refills in the same turn.
  Collision partition is by domain/files, existing claims
  override. Status counts are measured live and reconciled
  before quoting; running/queued/planned/stale stay distinct
  and sum to the total. Red `dev` pauses non-fix landing until
  a green run on the head or a superseded red head whose
  replacement stays inconclusive past grace; a failed status
  query clears nothing. Migration-number collisions renumber
  mechanically at merge (`.dev/scripts/migration-renumber.ts`);
  the database requirements checklist merges semantically
  (`.dev/scripts/database-requirements-merge.ts`); only a true
  same-box disagreement holds.
- **Done, landed and accepted are three different claims.**
  Work is *landed* when its PR or book merged to `dev` and
  `dev` CI is green on the merged head. An issue is *Done*
  only by the status derivation in
  `.agents/skills/reconcile-issues.md` (closed with acceptance
  met; landed-with-remaining is Todo; dropped/superseded keep
  their terminal labels). *Live acceptance* is verified in
  the maintainer's live client; green CI, mocks and previews
  are evidence, not acceptance, and unverified live state is
  named as such.
- **Hygiene is automatic** under the deletion rule in
  `.agents/skills/branch-and-stack.md`: proven-contained
  branches and their clean worktrees are deleted with exact
  counts, unique-commit branches only with the maintainer's
  explicit go; every commit is pushed straight to GitHub,
  enforced by `.githooks/post-commit` + `bun run github:sync`
  exit-failure on mismatch. Issue status, labels and boards
  are reconciled to the derivation, not to a file.

## Autonomy & gates

Requirements: `.agents/requirements/autonomy.md`. Bottleneck is
verification/integration: deterministic gates first, LLM review second,
human only for irreversible risk.

- Risk tiers (`bun .dev/scripts/risk-tier.ts` on your change): 0
  docs-only, 1 ordinary (agent review + skim), 2 schema/auth/deps/\>25
  files (deep review), 3 gates/CI/secrets/AGENTS/ADR/frozen tests
  (deepest review, evidence recorded on the PR). Tiers set review
  depth, not a separate human gate: a maintainer decision is
  needed only where the decision-asking definition is met
  (`.agents/skills/decision-asking.md`). Never edit gates, CI,
  `.dev/tests/acceptance/` to make your own change pass. PR use and
  external-PR approval: § Landing.

- **Capacity** is the one rule in § Landing: dynamic by measured
  headroom and landing rate, canonical cap value in
  `.dev/scripts/dispatch.ts`
  (`bun .dev/scripts/dispatch.ts --check --running <n>` exits 1
  with concrete refill assignments while below cap), partitioned
  by files so tracks land without colliding, refilled in the
  same turn a slot finishes.

- Heavy commands via semaphore:
  `bun .dev/scripts/heavy-gate.ts -- <cmd>` (detail:
  `.dev/scripts/AGENTS.md`).

- **No ratchets, no baselines, no budgets:** defect counts are zero in
  CI (`.dev/scripts/ratchets.ts` any/as/suppressions, silent-disabled
  submits, raw number inputs, profile-identity branches, shell hardcoded
  colours/arbitrary-px; styling literals, WCAG contrast failures, panel
  density bypasses (`.dev/scripts/density-audit.ts --strict` in verify
  static) and duplicate requirements-checklist items
  (`.dev/scripts/checklist-duplicate-titles.ts` in verify docs) likewise
  zero). Visual drift is measure-and-report in verify's headless section
  (`.dev/scripts/visual-regression.ts`, exact changed-pixel counts per
  profile surface, no pixel budget; missing baselines/blank frames fail,
  baselines update only via `--update --reviewed`). Test weakening
  (added skip/retry/ tautology in test/smoke files) fails preflight; a
  skip registered in `flaky-quarantine.yaml` in the same change is the
  legal path. Silent catch/fire-and-forget is zero in the triaged scopes
  of `.dev/scripts/silent-catch.ts`: a recovered failure is surfaced via
  `reportCaughtError`/`fireAndForget` or carries a reason comment at the
  site, and each triage tranche adds its scope to the gate. A nonzero
  count is a TODO item to fix, never a baseline to pin. Source-snippet
  test pins and catalogue floors are gated at zero
  (`.dev/tests/unit/source-pin-budget.test.ts`,
  `.dev/tests/unit/catalogue-floor-budget.test.ts`); absence assertions
  (`not.toContain`/`not.toMatch`/`not.toHaveProperty`) are gated at zero
  by `.dev/tests/unit/source-pin-audit.test.ts`. Arbitrary-number gates
  (file-size, coverage %, bundle/latency budgets) do not exist ---
  measure and report, do the best. Size/complexity limits warn only; one
  function per file is the convention, measured and reported in verify
  static (`.dev/scripts/one-function-report.ts`, multi-function +
  part-NN counts, no baseline to pin --- new files follow it by review,
  the burn-down is ordinary issue work). Docs update in the same change
  as behaviour (no docs-freshness count gate).

- Strict-plus TS (`.dev/scripts/strict-plus.ts`): flags beyond `strict`
  are adopted in `tsconfig.json` or their error count is zero, then they
  get adopted.
