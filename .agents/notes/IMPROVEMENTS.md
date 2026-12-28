# Improvements

Self-maintaining, always current: every proposal states what
Dockflow gains, in priority order, with the evidence that motivates it.
Items move to `.agents/notes/plans/` (plan + contract) when work starts, and leave
this list when verified. Ultracustomizable is the goal; every proposal
extends an existing system consistently and discoverably. Latency first,
heavy processing on the server, dependency choices discussed with Patrik.

Snapshot: 2026-12-27, taken while parallel work was landing (225 dirty
paths); counts are as-read and re-verified when each item starts.

## P0 — trust, first contact, measurable speed

1. **Setup checklist as the empty-workspace surface.** A server
   `setup.status` query reports signed-in, GitHub connected, chat key +
   gateway reachable, browser proxy self-test, vault + recovery key,
   last backup, social providers; the empty workspace renders it with a
   one-click fix per row, and a `setup-status` shell element badges
   anything needing attention. Evidence: blockers live in four panels
   (chat key, Google/Apple credentials, vault state) while first run
   shows three buttons. Plan first: `.agents/notes/plans/setup-state.md`.
2. **Visible backup, sync and production state.** Nightly off-VM
   `pg_dump` with rotation and a tested restore in `verify`; a
   `sync-status` shell element (saved / syncing / offline / conflict)
   driven by a real outbox with compare-and-swap versioning; Bun serves
   `dist/` same-origin for production and Tauri, with committed Drizzle
   migrations on boot. Evidence: `.postgres-data/` is the single copy,
   sync failures are silent `.catch(() => {})`, the dev server is
   production today.
3. **One perf budget, latency measured in verify.** A single budget
   recorded once (gzip + parse time), chunk-manifest leak assertions
   replacing substring matching, and headless interaction timings
   (omnibar keystroke→paint, tab switch, panel open) against the
   <50 ms / <100 ms budgets, reported per run. Evidence: AGENTS.md
   budgets <1.5 MB JS / <500 kB CSS, PRD + verify allow 2.6 MB / 550 kB,
   current initial JS is 2.48 MB, and the leak check matches theme-var
   names containing "mermaid".
4. **Prefetch as a customisable policy.** `general.prefetchStrategy`
   (pinned-only default / recents / all / off), hover/focus intent
   prefetch generalised from Settings nav into the panel registry,
   chunk-size-aware deferral for >1 MB chunks. Evidence: idle prefetch
   walks all 12 panels (~20 MB async chunks) competing with live work.

## P1 — one system everywhere

5. **One command registry.** Every action registers once
   `{id, label, category, icon, binding?, when, run}`; toolbar, context
   menu, palette, omnibar suggestions and the keybindings editor render
   from it. Palette corpus grows to settings, chats, keychain items,
   diagrams, tables, bookmarks and inactive-panel commands, with
   customisable prefix modes; `LocationSwitcher` merges into it; a `?`
   shortcuts overlay shows current bindings with click-to-rebind.
   Evidence: palette holds panels + ~11 hardcoded actions + active-panel
   toolbar only; keybindings per panel range from Browser 11 to eight
   panels at 0. Plan first: `.agents/notes/plans/command-registry.md`.
6. **Toolbar / omnibar / tab-bar customisation parity with the context
   menu.** A `general.toolbar` JSON layer (hide/rename/reorder/regroup
   per panel + custom actions), Settings → Toolbar editor reusing the
   context-menu config machinery, `toolbar.json` as a profile layer
   kind; the same pattern for omnibar (width, suggestions, ranking,
   mode chip) and tab bar (widths, close-button placement, dirty style,
   overflow behaviour, middle-click action). Evidence: context menu is
   fully customisable; toolbar customisation is one labels toggle.
7. **Customisation matrix completion, profile-layer-ready.** Fonts
   (picker, per-surface family, line-height, ligatures), editor cursor
   (style/blink/animation), global motion scale honouring reduced-motion
   on Motion/GSAP surfaces, optional UI sounds per event, panel-
   contributed status items with per-item format, notification
   placement/duration/mute, and settings sections for Files, Git,
   GitHub, Diagram and Settings panels plus deeper Editor/Terminal/
   Browser/Chat fields. Built-in profiles demonstrate their namesakes
   (VS Code bindings + context menu in the VS Code profile) and gain
   keybindings/toolbar/motion layer kinds. Evidence: 87 settings fields,
   five panels with no section, all six built-in `context-menu.json`
   layers empty.
8. **Panel-state contract.** `definePanel({empty, loading, error})`:
   shape-matched skeletons with `role="status"`, empty states with one
   primary action + its keybinding, errors with plain-language cause +
   Retry + Copy details + contextual fix; verify forces each state
   headlessly. Evidence: `PanelError` offers raw `error.message` with
   no action; skeleton/empty coverage varies by panel.
9. **Accessibility verification.** Live WCAG contrast ratios in the
   theme editor (warn, Patrik decides), verify gates for hover-only
   actions without focus equivalents and native `title=`, one
   `aria-live` announcer (panel change, toast, permission request, sync
   conflict), skip-to-panel link, non-colour dirty cue option.
   Evidence: 125 theme vars with zero contrast checking, 3 native
   `title=` leftovers, 3 `role="status"` total.

## P1 — code health

10. **God-file splits, one panel per change.** Database (2,505 lines) →
    Diagram (2,229) → Document (1,694) → Pdf (1,551) → Keychain →
    Browser → Settings → Flow; `lib/layout.ts` (1,680 lines, 54 exports)
    last, by domain behind a migration barrel. Leaf libs continue the
    one-function-per-file split (`document`, `keybindings`, `pdf`,
    `browser-url`, `omnibar`, `browser-engine`, `keychain-otp`).
    Refresh `.agents/notes/CODE-QUALITY.md` baselines once the tree settles.
11. **i18n completeness.** The ~100 literal `t()` keys absent from every
    locale (~96 `document.*`, `browser.loading`, 3 keychain) join
    EN/CS/SK; verify asserts every literal key exists in EN; the 356
    inline `defaultValue` copies retire; `i18n/index.ts` splits per
    language with one flat dotted key style. Evidence: locales are in
    perfect parity with each other (454 keys each) while the Document
    panel renders English for CS/SK.
12. **Dead-code baseline shrink.** Delete the 18 first-party dead
    exports in `knip-baseline.json`, exempt `components/ui/**` in
    `knip.json` instead of carrying 49 baseline lines, re-run knip after
    churn settles and fold fresh findings in.
13. **Unification helpers.** One `createContributionRegistry` factory
    (five private `emit` copies today), shared `is-record`, `as-record`,
    base64, `format-date-time`, `format-bytes`, `read-local-json`
    one-function files, one toolbar-icon adapter, shared `FindBar`,
    `PanelSidebar` and `PanelStatusFooter` components.
14. **Native-control sweep + gates.** Document/PdfTools select/range/
    checkbox controls join the shadcn primitives, `window.confirm` ×3
    becomes a shared confirm dialog honouring
    `general.confirmDestructive`, verify bans native `title=` on DOM
    elements and `window.confirm`. Typed payload unions retire the 42
    `as` casts in `keychain/item-editor.tsx`; the stale `eslint-disable`
    comment leaves with them.
15. **Hidden settings join the schema.** The 10 keys used in code and
    absent from `settings.json` (theme vars, profile state, icon
    mappings, shell layout, context menu, pinned panels, keybinding
    overrides) become declared hidden `json` fields with validators, so
    the schema is the single contract and settings search finds them.

## P1 — docs as a system

16. **Single-source docs.** AGENTS.md holds rules + gotchas, PRD holds
    status + roadmap, ADRs hold decisions, README holds run instructions
    + links; stack/panel/auth facts live in one place and link elsewhere.
    AUDIT / CODE-REVIEW / ARCHITECTURE-PRODUCT-REVIEW / raw audits fold
    into PRD + plans and archive as dated snapshots with status headers.
    A `.agents/notes/README.md` index lists PRD, ADRs, plans with status, parity
    and this file; verify extends freshness to README, TODO, plans and
    `.agents/AGENTS.md`, and checks ADR-index and plan-status truth
    (referenced scripts/files exist). Evidence: the same facts live in
    3–5 places and drift (budgets, shadcn counts, shell element counts,
    plan "implemented" claims ahead of code).
17. **Decision records catch up.** ADR for context-menu customisation,
    ADR for the `.agents/` canonical docs layout with root symlinks,
    superseding notes on ADR-0006 (33 ui primitives) and ADR-0024
    (context-menu layer), Date lines on every ADR. Binding rules read as
    positive statements throughout ("Desktop build is Tauri", "Database
    is plain PostgreSQL").

## P2 — compounding product

18. **Context bus + create-PR.** The written `.agents/notes/plans/context-bus.md`
    lands: send editor selection / git diff / terminal selection / DB
    result / browser page to Percy or an ACP agent, @file mentions,
    merged Git+GitHub source control with create-PR, agent diff-review
    tied to Git. This makes twelve apps feel like one product.
19. **Consistency leftovers.** Panel interiors join the spacing-token
    ownership table; in-panel bars (Browser nav, PDF bar, Chat/Keychain
    footers) become toolbar/status contributions or documented
    sanctioned exceptions; settings gain recently-changed and
    per-field reset-to-profile; chat token footer and per-conversation
    model persistence complete or retire.
20. **Sequencing.** Document parity verification proves the parity
    process first; Sheet follows Patrik's stack choice with a server
    formula engine; Slide follows Sheet; the browser companion
    extension spike precedes further Scramjet investment. Media preview
    in Files and multi-project switching verification rank ahead of all
    three.

## Done in this pass (2026-12-27)

- P0 #1 setup checklist: `setup.status` server query + empty-workspace
  checklist + `setup-status` shell element (contract
  `.agents/notes/plans/setup-state.md`).
- P0 #2 (element): `sync-status` shell element
  (saved/syncing/offline/conflict). Backup/restore + production
  serving remain open above.
- P0 #3 perf budget: `scripts/perf-budget.ts` single source, gzip +
  chunk-manifest leak checks and headless latency medians in verify.
- P0 #4 prefetch policy: `general.prefetchStrategy`
  pinned/recents/all/off + hover/focus intent prefetch.

- README rewritten to the current app: twelve panels, global toolbar,
  secondary areas, pinned placements, stacking profiles, device-flow
  GitHub, 33 ui primitives, `bun run verify`, links to canonical docs.
- PLAN.md aligned with ADR-0018: GitHub device flow is live; Google and
  Apple credential steps remain.
- PRD principle 4 sentence repaired, context-menu customisation stated
  positively, non-active-tab right-click marked done, profile layers
  include `context-menu.json`, shadcn count current.
- AGENTS.md shadcn count current. `data/` is gitignored.
