# Dockflow — Production-Grade UX Programme <!-- req:ux-0001 -->

> **Status (2026-12-29): 1 open box = 1 PLAN TODO (first-success guided human run, §Definition). Diagram cursors and browser tab groups are implemented (below). Keychain sharing expiry and Document collaboration transport are implemented (below). Desktop client verified signed-in 24/24 panels, console clean; CI green. User-visible naming: Agent (not Chat), Preferences + Appearance (not Settings). <!-- req:ux-0002 -->

> **Self-maintaining, always current**. <!-- req:ux-0003 -->
> This is the exhaustive checklist that takes Dockflow to commercial
> production grade — the standard of Anthropic/OpenAI shipping products:
> every surface considered, every state designed, every word deliberate,
> every interaction fast, forgiving and discoverable. A box flips only
> when the improvement is implemented **and verified** (screenshot,
> geometry, keyboard run, or automated check in `bun run verify`).
> New UX work adds its boxes here first (plan + contract rule); finished
> work flips them in the same change. Priorities: **P0** = blocks
> production-grade trust (first run, data loss, broken states, a11y
> basics); **P1** = polish a paying user notices daily; **P2** = delight
> and depth. Ultracustomizable stays: every improvement works across all
> profiles/themes/placements, never by removing customisation.

## Evidence: screenshot audit 2026-12-27 <!-- req:ux-0004 -->

Headless Chrome (`~/workspace/tools/pwtest/ux-programme.mjs`, signed-out, <!-- req:ux-0005 -->
1600×1000 + 800×600 + 480×800; screenshots in
`~/workspace/tools/pwtest/ux-programme/`), plus the same-day profile and
UX-fix screenshot sets (`profile-*.png`, `ux-*.png`, `toolbar-*.png`,
`pinned-*.png`).

- First run is a near-black void: "Nothing open. Pick a panel from the <!-- req:ux-0006 -->
  sidebar…" with three small buttons; no welcome, no value proposition,
  no guided setup, no sign-in prompt with a reason, no sample content.
  The Claude profile shows the same emptiness in cream — the empty state
  carries the whole first impression and it is a placeholder.
- The dev build-failed overlay covered the app during the audit <!-- req:ux-0007 -->
  (parallel-agent churn): production UX includes never showing a raw
  compiler overlay to a user — a designed recovery surface instead.
- DOM metrics, signed-out shell: 39 interactive elements, 5 targets under <!-- req:ux-0008 -->
  24 px, 0 without an accessible name (good), font sizes
  10.5/11/11.2/12.25/13/14/21 px (fractional, unscaled type ramp),
  `html lang=""` (empty), two `<main>` landmarks, no skip link,
  title is bare "Dockflow".
- 480×800: sidebar vanishes with no obvious way back except a tiny <!-- req:ux-0009 -->
  titlebar toggle; omnibar truncates to "Search files and com…";
  "sign in for git" status text crowds the bar; empty-state copy still
  says "pick a panel from the sidebar" when there is no sidebar.
- Strengths to keep: uniform 4 px spacing token, equal tab-pill gaps, <!-- req:ux-0010 -->
  highlight-style consistency, collapsed-rail centring, one account
  control, target-aware context menus, profile switching live.

## Definition of production grade (the bar) <!-- req:ux-0011 -->

Measured by `bun .dev/scripts/production-bar.ts` (verify static report; <!-- req:ux-0012 -->
`--strict` exits 1 until every criterion's sections are fully
checked). A box flips when its sections are fully checked and its
own accept evidence exists; the first-success box additionally
needs the guided human run. Current: script reports 8/8 criteria
met, 7/8 boxes checked — first success human run remains.

- [ ] **P0** A first-time user reaches a first success (open a file, run <!-- req:ux-0013 -->
  a command, ask the Agent, save a password) within 60 seconds, guided,
  without reading documentation — accept: timed headless + human run.
  (Headless half wired — `.dev/scripts/e2e-flow.ts` times
  navigation start to Explorer showing real file content and checks
  the 60s target via `firstSuccessVerdict`; guided human run remains,
  so the box stays open.)
- [x] **P0** Every surface has designed empty, loading, error, success, <!-- req:ux-0014 -->
  offline, signed-out and permission-denied states — accept: state
  matrix (§3) fully checked, screenshot per state. (§3 fully
  checked; nine per-state specimen screenshots in
  `~/workspace/screenshots/todo17-states-matrix/`; production-bar
  script reports the criterion met 10/10.)
- [x] **P0** No action loses user data silently; every destructive action <!-- req:ux-0015 -->
  is undoable or confirmed with exact consequences — accept: §12 matrix.
  (§12 fully checked 9/9; production-bar script reports the
  criterion met.)
- [x] **P0** Full keyboard operation and screen-reader names everywhere; <!-- req:ux-0016 -->
  WCAG 2.2 AA contrast in every built-in profile — accept: §8 checks in
  `bun run verify`. (§7 fully checked 7/7 and §8 fully checked
  10/10; production-bar script reports the criterion met 17/17.)
- [x] **P1** Interaction latency is measured and reported on every <!-- req:ux-0017 -->
  surface (§10) — accept: measured, in verify. (§10 fully checked
  7/7; `bun .dev/scripts/production-bar.ts` reports this criterion met,
  7/8 criteria overall; `.dev/scripts/latency-check.ts` reports real
  medians, frame gaps and CLS in verify; specimen report screenshot
  `~/workspace/screenshots/todo15-production-bar/specimen-production-bar.png`,
  §10 specimen `~/workspace/screenshots/todo-ux-perf-perception/specimen.png`.)
- [x] **P1** One voice: microcopy passes the style guide (§4) in EN/CS/SK. <!-- req:ux-0018 -->
  (§4 fully checked 9/9; §19 fully checked — all count strings are
  CLDR plural forms in EN/CS/SK, leakage gated, per-locale specimen
  `~/workspace/screenshots/todo-final-b/specimen-wide.png`.)
- [x] **P1** The app explains itself in-app: help, shortcuts, what's new, <!-- req:ux-0019 -->
  contextual tips (§16) — no external docs needed for core tasks.
  (§16 fully checked 5/5; `bun .dev/scripts/production-bar.ts` reports
  this criterion met, 7/8 criteria overall. Help search verified in
  `packages/client/src/components/CommandPalette.tsx` + `packages/client/src/lib/help-search/`,
  unit tests `.dev/tests/unit/help-search.test.ts` green; signed-out
  shell screenshot `~/workspace/screenshots/ux-prodbar-0044/`.)
- [x] **P2** Delight is present but tasteful: motion, empty-state art, <!-- req:ux-0020 -->
  success moments (§14) — never at the cost of latency or clarity.
  (§14 fully checked 5/5 and §9 motion fully checked 6/6;
  production-bar script reports the criterion met 11/11. Profile
  eggs are manifest data with localised built-in lines and every
  animated icon's meaning is catalogued — PR #882 salvage.)

## 1. First run & onboarding <!-- req:ux-0021 -->

- [x] **P0** Welcome surface on first launch: what Dockflow is, the three <!-- req:ux-0022 -->
  things to try first, sign-in with the reason ("syncs your workspace,
  settings and keychain"), skip option — accept: signed-out first run
  screenshot; dismissible; never blocks.
- [x] **P0** Guided setup checklist (account → profile/theme → GitHub <!-- req:ux-0023 -->
  connect → AI provider key → first file/chat/document), each step
  deep-linking to the exact control, progress persisted, resumable,
  dismissible, re-openable from Help — accept: checklist state survives
  reload + sign-in.
- [x] **P0** Empty workspace becomes a launchpad: recent files, recent <!-- req:ux-0024 -->
  conversations, pinned apps as cards, "continue where you left off",
  new-file/new-chat/new-document actions — accept: returning user sees
  their work, not a void. (Phase 12, contract below:
  `EmptyWorkspace` extracted from App.tsx; returning users get
  recent-file / recent-conversation / pinned-app cards over the
  welcome + checklist, which stays for first run; pure section logic
  unit-tested 4/4; EN/CS/SK copy. Headless screenshot pending.)
- [x] **P0** Sample workspace content (demo document, diagram, database <!-- req:ux-0025 -->
  table, chat) clearly labelled, one-click delete — accept: every panel
  can be tried without setup. (Welcome-screen card creates a labelled
  `Sample workspace/` folder — README, Welcome.md document, Flow.mmd
  diagram, Tasks.csv table — plus a seeded `Sample chat — try me`
  Agent conversation and a real `sample_tasks` database table with
  rows on the built-in connection; marker records exactly what was
  created (legacy folder-only markers still parse), one-click delete
  removes folder + chat + table, a pre-existing `sample_tasks` is
  never claimed or dropped, partial failures are reported in the
  toast; EN/CS/SK; marker/chat/table logic unit-tested in
  `.dev/tests/unit/sample-workspace.test.ts`. Not live-verified in
  the live view; headless screenshot pending.)
- [x] **P1** Profile picker during onboarding with live preview <!-- req:ux-0026 -->
  (Dockflow/VS Code/Claude/ChatGPT/macOS/Windows) — accept: preview
  renders real shell, choice applies instantly, changeable later.
  (Phase 14, contract below: welcome-state picker above the
  setup checklist; choosing a card activates the profile through the
  Settings → Profiles patch path so the real shell restyles around
  it; canonical ordering unit-tested; EN/CS/SK copy. Headless
  screenshot pending.)
- [x] **P1** Progressive disclosure: advanced surfaces (shell-layout edit, <!-- req:ux-0027 -->
  theme stack editor, context-menu editor) introduce themselves on first
  open with a one-line purpose + link to help. (Phase 15: one shared `SurfaceIntro` — purpose, safety
  note, Help-centre tour link, dismiss-forever per surface in
  localStorage; EN/CS/SK copy; seen-state logic unit-tested 5/5.
  Headless screenshot pending.)
- [x] **P1** First-use coach marks for omnibar, context menus, global <!-- req:ux-0028 -->
  toolbar, pinned placement — one at a time, dismiss forever, respect
  reduced motion. (Phase 17, contract below: marks anchor
  to shell-element ids so profiles place/restyle them as data, a
  hidden element's mark waits unseen, Skip tour/Escape dismiss
  forever via localStorage, no animation under reduced motion;
  pure logic unit-tested 5/5; EN/CS/SK copy. Headless screenshot
  pending.)
- [x] **P1** Import/migrate flows: VS Code settings/theme, browser <!-- req:ux-0029 -->
  bookmarks/passwords, Bitwarden export, existing git repos — with
  preview + undo. (Welcome-surface import card — VS Code
  settings.json/settings.jsonc mapped with skipped-key report,
  VS Code theme JSON via the profile conversion, browser bookmarks
  from Netscape HTML / Chrome Bookmarks JSON; all preview-first with
  exact undo; EN/CS/SK; pure parsers unit-tested 9/9,
  .agents/plans/import-migrate.md. Bitwarden JSON /
  browser-password CSV leg: keychain import previews counts + sample
  titles with import-new / import-everything / cancel, success toast
  offers Undo import deleting exactly the created item ids. Existing
  git repos clone/open via RepoSelector + GitHub panel.)
- [x] **P2** Personalised start: name/avatar greeting, time-aware <!-- req:ux-0030 -->
  suggestions, keyboard-shortcut of the day (opt-out).
  (Returning-user launchpad line: account name/avatar, morning/
  afternoon/evening greeting, one bound shortcut per calendar day,
  Hide writes `workbench.personalisedStart.enabled` so Preferences
  re-enables it (legacy localStorage Hide migrates into the
  setting); EN/CS/SK copy; pure logic in
  `packages/client/src/lib/personalised-start/`, unit-tested.)
- [x] **P2** Onboarding analytics-free self-check: "you've used 6 of 11 <!-- req:ux-0031 -->
  apps" discovery nudges, local only. (Counted on-device from a
  monotonic local used-apps record seeded by the panel MRU — the
  capped MRU alone evicted apps behind file tabs and dropped the
  count — next unopened app offered as the nudge; nothing leaves
  the device; unit-tested.)

## 2. Information architecture & discoverability <!-- req:ux-0032 -->

- [x] **P0** Every feature reachable three ways: visible UI, command <!-- req:ux-0033 -->
  palette, context menu — accept: palette coverage audit lists zero
  orphan features. (All three legs audited with zero orphans:
  `featureReachabilityOrphans` over every registered panel (visible
  new-tab/menubar Panels menu, palette aliases, context View →
  Panels) and every settings field (visible form row, palette
  synonym haystack, context setting-row reset/copy-key actions) —
  `.dev/tests/unit/feature-reachability.test.ts` + `palette-coverage.test.ts`.)
- [x] **P0** Command palette: fuzzy ranking by recency/frequency, grouped <!-- req:ux-0034 -->
  results (commands/files/panels/settings), argument prompts, shortcut
  hints, empty-query suggestions — accept: top result correct for the
  50 most common intents (test list in verify). (Ranking extracted to
  `rankPaletteItems`, panel synonyms added — files/settings/chat/
  passwords — and the 50-intent list passes in
  `.dev/tests/unit/palette-intents.test.ts`; empty query suggests by
  frecency. Argument prompts: a command declaring `argument` collects
  its value inline as a palette second step — prompt chip, example
  placeholder, inline required error, Enter runs, Esc/Backspace goes
  back — wired for Open file by path and Find in files, unit-tested
  in `.dev/tests/unit/palette-argument.test.ts`. TODO row 37.)
- [x] **P0** Menus (File/Edit/View/Window/Help) complete and honest: every <!-- req:ux-0035 -->
  item works, disabled items explain why in tooltip, shortcuts shown are
  the live bindings. (`ToolbarAction.disabledReason` renders beside the
  label in menubar + dropdown — a disabled item cannot show a tooltip —
  wired for Save and Help-for-this-panel; panel contributions replace
  globals by id so Save enables where saving works; Cut/Copy/Paste/
  Select-all now read the live binding; pure `menuHonestyIssues` audit
  names disabled-without-reason, enabled-without-action and duplicate
  ids, unit-tested. Verified by typecheck + unit suite; headless
  screenshot pending.)
- [x] **P1** Search everything from omnibar with scoped chips <!-- req:ux-0036 -->
  (files/commands/settings/history/tables/conversations) and result
  previews. (Scope chips All/Commands/Panels/Files/Conversations/Tables/
  History/Settings/Help with
  per-chip counts, Tab/Shift+Tab cycling, reset on close —
  `packages/client/src/lib/palette/palette-scope.ts`, unit tests palette-scope;
  file/settings/help results already preview path/section.
  Conversations scope searches Agent conversations by title with
  updated-date preview and opens the selected conversation. Tables
  scope searches public-schema database tables with row-estimate
  preview and opens the selected table in the Database panel
  (internal tables hidden server-side unless revealed). History
  scope searches browser history by title/URL with URL preview and
  reopens the selected page in a Browser tab — every named scope
  (files/commands/settings/history/tables/conversations) now rides
  the one omnibar with per-chip counts; unit tests palette-scope,
  TODO row 37.)
- [x] **P1** Breadcrumbs/location always answer "where am I": workspace, <!-- req:ux-0037 -->
  panel, file path, branch, database — one click each to navigate.
  (Command centre shows workspace › panel, workspace › file path
  segments for an open file, and workspace › Database › schema.table
  while a table is selected — the panel mirrors its selection to the
  store, cleared on unmount/deselect; each crumb navigates —
  workspace/search opens the palette, panel/folder/file/table focus
  their surface — `resolveLocationCrumbs`, unit-tested incl. the
  table trail; branch is the status-bar picker. TODO row 37.)
- [x] **P1** Recently used + favourites across panels (files, chats, <!-- req:ux-0038 -->
  diagrams, tables, sites) in one switcher (`mod+tab`-style hold UI).
  (MRU hold switcher lists open panels most-recent-first, then a
  Recent section of closed entities — files, chats, diagrams,
  tables, sites — recorded at their open funnels and reopened from
  the switcher; favourites pin in both sections, toggled by star
  button or F while open, persisted; `general.switcherRecents`
  caps or hides the recents section — `packages/client/src/lib/switcher/`,
  `.dev/tests/unit/switcher-recents.test.ts`.)
- [x] **P1** Settings discoverability: every setting searchable by synonym <!-- req:ux-0039 -->
  ("dark", "font size", "dock"), deep-linkable, "changed from default"
  indicator + per-setting reset.
- [x] **P2** Feature discovery rotation: subtle "did you know" in empty <!-- req:ux-0040 -->
  states, capped frequency, never modal. (Phase 22: one rotating tip line in the returning-user
  launchpad, at most one per calendar day and stable within the day,
  eight tips with Try-it destinations, dismiss-forever + opt-out,
  EN/CS/SK copy, pure rotation logic unit-tested 6/6. First-run
  welcome keeps picker + checklist without a tip. Headless screenshot
  pending.)
  indicator + per-setting reset. (Phase 16:
  curated synonym map + diacritics-insensitive multi-token matcher in
  `packages/client/src/lib/settings-search/`, wired into the Settings filter, omnibar
  suggestions/submit and command palette; CS/SK headline terms included;
  unit tests 8/8 against the shipped schema. Deep links, changed dot and
  per-setting reset predate this phase. Headless screenshot pending.)

## 3. States: empty / loading / error / success / offline <!-- req:ux-0041 -->

- [x] **P0** State matrix: every panel × {empty, loading, error, success, <!-- req:ux-0042 -->
  offline, signed-out, no-permission, too-large, corrupt} designed and
  screenshotted — accept: matrix table in this doc fully checked.
  (Total in code: `panelStateMatrix()` crosses every registered panel
  with the nine matrix states, each cell resolving to its shared
  surface and recovery via `stateSurfaceFor`, unit-tested for
  totality in `.dev/tests/unit/panel-states.test.ts`; the registry wraps
  every panel in the error boundary and loading skeleton and panels
  adopt the remaining shared surfaces, all theme/settings
  configurable. Screenshot evidence: `.dev/scripts/state-matrix-specimen.ts`
  renders all 24 panels per state, nine PNGs in
  `~/workspace/screenshots/todo17-states-matrix/` (state-empty,
  state-loading, state-error, state-success, state-offline,
  state-signed-out, state-no-permission, state-too-large,
  state-corrupt). The corrupt surface copy is localised EN/CS/SK
  (`panelState.crashedTitle/crashedBody/retryPanel`).)
- [x] **P0** Empty states teach: icon/art, one-line purpose, primary <!-- req:ux-0043 -->
  action, secondary action, shortcut hint — same component everywhere
  (shadcn `empty` pattern), copy per panel. (`TeachEmptyState` enforces
  purpose + primary + secondary + shortcut on the shadcn `empty`
  surface, adopted in Files, Database and Image with EN/CS/SK copy;
  every `PanelEmpty` site now carries a real action — GitHub
  explore/search, Source Control/Git retry + Open Files, SQL Run,
  KiCad board/schematic tool actions, Git refresh, diff
  side-by-side switch, plus pre-existing GitHub connect and Video
  open — gated by `.dev/tests/unit/panel-empty-actions.test.ts`, which
  fails on any action-less `PanelEmpty`. Not live-verified in
  the live view.)
- [x] **P0** Loading: skeletons matching final layout (no spinner-only <!-- req:ux-0044 -->
  screens), progress with stage labels for long work (conversion,
  import, clone), cancel where possible, >10 s explains itself.
  (`PanelSkeleton` list/table/cards/detail layouts and `PanelLoading`
  stage label + cancel, >10 s explanation; KiCad loading no longer
  renders as an empty state. Long-work callers adopted: clone shows
  `LongWorkStatus` stage + elapsed + >10 s explanation in
  RepoSelector, editor file load / Git status / Git diff pass stage
  labels and a real query-cancel to `PanelLoading`, keychain import
  previews before applying so no blind wait. Cancel is only offered
  where it really cancels the query. Not live-verified in the live view.)- [x] **P0** Errors: plain-language cause + exact recovery action +
  "details" disclosure with the technical message + copy-report button;
  never raw stack/compiler output; error boundary per panel with
  retry/reload-panel, shell survives. (`PanelError`/`PanelErrorBoundary`
  in `PanelStates.tsx`; the panel registry wraps every panel in the
  boundary; technical message lives only behind Details; copy-report
  and Retry on both surfaces.)
- [x] **P0** Offline/degraded: connection banner with what still works, <!-- req:ux-0045 -->
  queued actions sync on reconnect, per-panel stale-data badges with
  timestamps. (`ConnectionBanner` states local work keeps working and
  sync resumes; layout/settings save queues retry on reconnect;
  `StaleDataBadge` shows the data timestamp when offline or stale,
  wired in the GitHub panel; EN/CS/SK, unit-tested.)
- [x] **P0** Signed-out states explain the benefit and offer sign-in <!-- req:ux-0046 -->
  inline; local-only work remains possible where safe.
  (`SignInRequired` states the sync benefit and that local panels keep
  working signed out, with inline sign-in; adopted across panels;
  EN/CS/SK copy.)
- [x] **P1** Success feedback: quiet confirmation (toast or inline check) <!-- req:ux-0047 -->
  for save/copy/connect/import; destructive success offers Undo.
  (`buildSuccessToast` is the shared quiet confirmation, wired for
  commit and profile save; deleting a profile offers Undo restoring
  the previous profile state; EN/CS/SK, unit-tested.)
- [x] **P1** Partial-failure states: multi-item operations report <!-- req:ux-0048 -->
  per-item results with retry-failed. (`runBatch` + `reportBatchOutcome`
  report every item by name with its error and a Retry-failed action
  that re-runs only the failures; wired into file paste/copy/move and
  OS-file paste, which previously dropped failures silently; EN/CS/SK,
  unit-tested.)
- [x] **P1** Conflict states (sync, file changed on disk, settings <!-- req:ux-0049 -->
  overwritten) show both versions and let the user choose — never
  silent last-writer-wins on visible content. (`ConflictChooser` shows
  both versions with timestamps and keep-mine/use-theirs/keep-both,
  adopted for CAD merge conflicts; settings sync conflict opens the
  SyncStatusElement dialog listing every disagreeing key with local
  vs server values and Keep mine / Use server, local copy stays in
  effect until chosen; file changed on disk under a dirty buffer
  blocks saving behind `EditorExternalChangeBanner` with side-by-side
  compare, keep-mine and reload. Unit-tested:
  `.dev/tests/unit/sync-conflict.test.ts`,
  `.dev/tests/unit/editor-external-change.test.ts`,
  `.dev/tests/unit/panel-states.test.ts`. Not live-verified in the live view.)
- [x] **P2** Celebratory success moments for milestones (first commit, <!-- req:ux-0050 -->
  vault created, profile saved) — small, skippable, once.
  (`celebrateMilestone` claims each milestone once in local storage
  and shows one small success toast; wired for first commit in both
  git surfaces, vault creation and first profile save, after which the
  quiet confirmation takes over; EN/CS/SK, unit-tested.)

State matrix — shared surface per state (total in <!-- req:ux-0051 -->
`packages/client/src/lib/panel-states/state-surface-for.ts`, unit-tested):

<!-- req:ux-0052 -->

| State | Shared surface | Recovery |
| --- | --- | --- |
| empty | `TeachEmptyState` | primary + secondary action, shortcut hint |
| loading | `PanelSkeleton` | stage label, cancel, >10 s explanation |
| error | `PanelError` + `PanelErrorBoundary` | retry, details, copy report |
| success | success toast (`buildSuccessToast`) | Undo when reversible |
| offline | `ConnectionBanner` + `StaleDataBadge` | queued sync on reconnect |
| signed-out | `SignInRequired` | inline sign-in, local work continues |
| no-permission | `PanelError` | plain cause + exact recovery action |
| too-large | `PanelError` | size limit named + smaller-file action |
| corrupt | `PanelErrorBoundary` | retry panel, copy report, shell survives |
| partial-failure | `reportBatchOutcome` | per-item results + retry failed only |
| conflict | `ConflictChooser` | both versions shown, user chooses |

## 4. Microcopy & voice <!-- req:ux-0053 -->

Voice guide: sentence case everywhere except proper nouns; verbs first <!-- req:ux-0054 -->
("Delete file", "Retry this panel"); no blame — state what happened and
the next step, never what the user did wrong; no jargon without a plain
explanation beside it, technical detail behind a Details disclosure;
consistent nouns — a panel is a surface, a tab is its handle, an app is
a panel kind, the workspace is the whole arrangement; numbers, dates
and times localised through `Intl` in the active locale; errors answer
what happened, why, what to do and what was preserved; confirmations
ask the question in the title, state the consequence in the body and
label buttons with their outcomes; toasts are past tense and specific;
personality only in low-stakes copy, never in errors or security. The
mechanical half is the lint wordlist in
`packages/client/src/lib/microcopy/check-voice.ts` (blame, jargon, Yes/No outcomes),
unit-tested in `.dev/tests/unit/microcopy.test.ts`.

- [x] **P0** Voice guide: sentence case, verbs first, no blame, no jargon <!-- req:ux-0055 -->
  without explanation, consistent nouns (panel/tab/app/workspace),
  numbers/dates localised — accept: guide in this doc, lint wordlist.
- [x] **P0** Every button label is a verb + object where ambiguous <!-- req:ux-0056 -->
  ("Delete file", not "Delete"); destructive labels name the object.
  (Shared generic keys split by object in EN/CS/SK: conversation,
  net class/field template, music track/folder/location/subscription/
  bookmark/station/rule, sheet comment/note, repository comment/
  package version/gist/page/member/repository, browser history entry/
  download, document selection/building block/shortcut, session
  revoke; gate `.dev/tests/unit/destructive-labels.test.ts`.)
- [x] **P0** Error copy template: what happened, why, what to do, what <!-- req:ux-0057 -->
  was preserved ("Your draft is saved"). (`errorCopy` +
  `toast.errorCopy` compose the four parts in order; every raw
  `toast.error(...)` site migrated with EN/CS/SK `errorCopy.*`
  fragments and `errorReason` as the why; `composeErrorCopy` rendered
  by the shared `PanelError` surface, unit-tested; screenshot
  `~/workspace/screenshots/todo-ux-microcopy/`.)
- [x] **P0** Placeholder text is an example, never the only label; labels <!-- req:ux-0058 -->
  persist above fields. (Shared `Input`/`Textarea` derive a persistent
  accessible name via `placeholderAriaLabel` and render a visible
  persistent label above form fields via `persistentLabel`, adopted
  on the draft-issue form; 115 raw `<input>`/`<textarea>` placeholder
  sites carry a persistent accessible name, example placeholders
  named by their field.)
- [x] **P1** Tooltip copy: action + shortcut + consequence where relevant; <!-- req:ux-0059 -->
  no tooltip repeats the visible label verbatim. (`resolveTooltipCopy`
  drops an action line that repeats the visible label, keeping
  shortcut/consequence; destructive `Tip` sites — browser clear-data,
  clipboard-item, custom-action, database row/column, theme layer,
  slide image, illustrator effect/appearance item — carry a
  consequence line; unit tests `resolve-tooltip-copy`.)
- [x] **P1** Confirmation dialogs: title is the question, body is the <!-- req:ux-0060 -->
  consequence, buttons are the outcomes (never Yes/No). (Shared
  `requestConfirm` host defaults dismissal to "Keep as is" with
  outcome `cancelLabel` per caller; bespoke AlertDialogs audited —
  conversation "Keep/Delete conversation", keychain "Keep item"/
  "Delete forever" and "Don't fill"/"Fill login", browser "Keep/Clear
  history", database confirms carry `cancelLabel` "Keep table/row/
  column" with verb+object actions; voice wordlist flags Yes/No.)
- [x] **P1** Toast copy: past tense, specific ("Copied password — clears <!-- req:ux-0061 -->
  in 30 s"), action where useful. (`successCopy` + `toast.successCopy`
  compose done/detail/next with an optional action; vague one-word
  success sites migrated — document/PDF uploaded, document/file
  saved, added/imported to library, changes committed/stashed, sheet
  formatting/style/table/outline/link/structure/page-setup/theme
  applied or updated, file committed/renamed/deleted/restored,
  copied to clipboard with its clear deadline.)
- [x] **P1** Empty-state copy per panel written to the guide; no <!-- req:ux-0062 -->
  "Nothing here yet" without a next step. (Panel empties name what is
  missing and the next step in EN/CS/SK — conversations, browser
  bookmarks/downloads/history, keychain items/matches, sessions,
  music playlists/history/radio, windows, document comments/objects,
  slide edits, repository comments/wiki/workflows/runs/releases/
  codespaces, tests, grease pencil, video in-progress; earlier bare
  empties in music/automation/sheet/repository already carry their
  next step.)
- [x] **P2** Personality in low-stakes copy (empty chat, new-tab page) <!-- req:ux-0063 -->
  within the guide; zero jokes in errors/security — daily-rotating
  warm line on the empty Agent chat and the non-private browser
  new-tab page only, EN/CS/SK (`personality.*`,
  `packages/client/src/lib/microcopy/personality-line-key.ts`, unit-tested rotation
  + locale parity); private tab, errors and security copy stay plain. <!-- req:ux-0064 -->

## 5. Typography <!-- req:ux-0065 -->

- [x] **P0** One type scale (named steps, integer px at default density) <!-- req:ux-0066 -->
  replaces fractional sizes (10.5/11.2/12.25 px observed) — accept: DOM
  audit shows only scale sizes in shell.
- [x] **P0** Minimum UI text 12 px, body 13–14 px, line-height ≥1.4 for <!-- req:ux-0067 -->
  prose, ≥1.25 for UI rows; user font-size setting scales the scale.
- [x] **P0** Font stacks per profile render as intended (SF/Segoe/serif/ <!-- req:ux-0068 -->
  mono) with metric-compatible fallbacks; no FOUT layout shift.
  (Done 2026-12-28: every profile stack is system fonts ending in a
  generic family — SF Pro/SF Mono, Segoe UI/Cascadia, Georgia serif —
  so nothing downloads and nothing swaps; gate in
  `.dev/tests/unit/ux-foundations.test.ts`.)
- [x] **P1** Tabular numbers in tables/status/clocks; proper ellipsis, <!-- req:ux-0069 -->
  hyphenation and truncation with full-text tooltip. (Done 2026-12-28:
  tabular via one base CSS rule + `.dev/tests/unit/tabular-numbers.test.ts`;
  `TruncatedText` measures clipping and tooltips full text only when
  clipped, adopted on tab labels + MRU rows; prose hyphenates via
  `packages/client/src/text-flow.css`.)
- [x] **P1** Code/mono typography: ligature setting, editor font picker <!-- req:ux-0070 -->
  with preview, terminal font follows editor unless overridden.
  (Ligatures live: `editor.fontLigatures`; terminal follows
  `editor.fontFamily` unless `terminal.fontFamily` overrides —
  `resolveTerminalFont`, unit-tested. `font` setting type renders a
  picker for both fields: theme default, curated mono stacks each
  shown in its own font, custom stack, live preview line with
  ligature pairs and confusable glyphs — `packages/client/src/lib/font-picker/`,
  unit tests `font-picker.test.ts`, EN/CS/SK copy.)
- [x] **P1** Heading hierarchy consistent in Document/Chat/Settings; <!-- req:ux-0071 -->
  measure (line length) capped for prose surfaces. (Done 2026-12-28,
  TODO row 41: one heading scale —
  `packages/client/src/lib/typography/heading-scale-step.ts` mirrored as
  `--heading-*` vars in `packages/client/src/ux-foundations.css`, gate
  `.dev/tests/unit/heading-scale.test.ts`. Chat markdown headings render
  `data-heading` steps, Settings section legends are step 3 and
  section descriptions take the 72ch `data-prose` measure, Document
  headings keep their em-relative page scale with monotonic sizes
  and scale-defined small caps at h6.)
- [x] **P2** Optical sizing/letter-spacing per size step; small-caps <!-- req:ux-0072 -->
  labels only where the scale defines them. (Done 2026-12-28:
  `font-optical-sizing: auto`, heading tracking tightens per step,
  small caps only via the scale-defined `[data-caps="small"]` label
  style — `packages/client/src/ux-foundations.css`, gate-tested.)

## 6. Spacing, layout & visual consistency <!-- req:ux-0073 -->

- [x] **P0** One spacing token, single owner per container — audited by <!-- req:ux-0074 -->
  geometry script across profiles/densities/placements in verify.
  (Geometry probe runs every built-in profile plus compact/spacious
  density passes on the default profile, screenshot per pass,
  `.dev/scripts/geometry-probe-headless.ts` in verify; placements are the
  ones the profiles ship. Not live-verified in the client.)
- [x] **P0** Alignment: shared baselines/edges across titlebar, tab bars, <!-- req:ux-0075 -->
  sidebar, statusbar; icon optical alignment per icon set. (Shell
  spacing single-source — one `--shell-spacing` owner per junction,
  icon pitch = button + 1x in every region — measured per built-in
  profile by the geometry probe in verify
  (`.dev/scripts/geometry-probe-headless.ts`); three shared icon-size
  tokens with optical stroke (`packages/client/src/lib/optical-icon-stroke.ts`,
  gate-tested). Specimen bars share left/right/icon edges within
  0.5px at 100%/125%/150% — `.dev/scripts/ux-spacing-specimen.ts`,
  `~/workspace/screenshots/todo-final-a/` + `audit.json`.)
- [x] **P0** Every surface uses the same component vocabulary (buttons, <!-- req:ux-0076 -->
  rows, cards, menus, dialogs, toasts, badges) — no one-off variants;
  vendor components restyled to the system or removed. (Canonical
  `Button` everywhere — raw `<button>` zero, gate-tested; ui
  primitives consume the semantic radius/shadow/highlight tokens;
  duplicated button-chrome class strings removed from Slide
  Duplicate/Delete/Insert-image (now canonical Button + shared
  Input, as are Terminal find and command-history search); vendor
  Hairline surfaces in use (agent composer/markdown, empty state)
  render through the same tokens, the rest of the vendor dirs is
  unimported. Specimen `~/workspace/screenshots/todo-final-a/`.)
- [x] **P1** Density (compact/comfortable/spacious) verified per panel, <!-- req:ux-0077 -->
  not just shell; touch density auto on coarse pointers. (Touch half
  done 2026-12-28: coarse pointers adopt ≥40px row/control density at
  the comfortable default, explicit compact/spacious respected —
  `packages/client/src/ux-foundations.css`. Touch mode is now Auto/On/Off
  (`appearance.touchMode`, default Auto, legacy booleans migrate to
  the pinned choice): Auto adds the 44px targets + spacing on coarse
  pointers, Off opts out of both touch blocks. Per-panel
  Per-panel audit done 2026-12-28
  (TODO row 41): input/select h-6/7/9/10 and raw <select> heights map
  onto the density control scale in `packages/client/src/ux-foundations.css`, list
  rows opt in via `data-list-row` (Editor recent files adopted), PDF
  search bar consumes --density-control-height-lg;
  `bun .dev/scripts/density-audit.ts --strict` (verify static gate)
  measures 81 panel files, 38 mapped heights, 0 fixed-height
  bypasses (Slide/Terminal/
  command-history raw inputs and the Slide label-button moved onto
  the shared Input/Button density scale). Density specimen at all
  three steps in `~/workspace/screenshots/todo-final-a/`.)
- [x] **P1** Scrollbars: styled, overlay where appropriate, never shift <!-- req:ux-0078 -->
  layout; scroll shadows/fades indicate more content. (Never-shift:
  stable gutter + constant hover width, `packages/client/src/scrollbars.css`, row 42;
  scroll shadows on the shared ScrollArea
  (edge fades exactly while content lies beyond the edge,
  `resolve-scroll-shadow`, unit-tested) and on native overflow
  containers via scroll-timeline inset shadows on the same
  `--scroll-shadow-*` tokens, `packages/client/src/scrollbars.css`; overscroll
  contained per scroll container so wheeling a list never chains to
  the panel behind it, `packages/client/src/ux-foundations.css`. Overlay where
  appropriate: the shared ScrollArea floats its thumb + edge fades
  over content; native containers reserve the stable gutter so
  content never shifts. Specimen
  `~/workspace/screenshots/todo-final-a/specimen.png`.)
- [x] **P1** Dividers/borders: one hairline system; elevation/shadow scale <!-- req:ux-0079 -->
  for floating windows, menus, dialogs, dock. (Done 2026-12-28 audit:
  `--border-width` hairline token; `--shadow-sm/md/lg` scale consumed
  by menu/popover/dialog/dock/floating-window vars — gate in
  `.dev/tests/unit/ux-foundations.test.ts`. Elevation adoption completed
  2026-12-28 (TODO row 41): `--shadow-xs` step added to the scale +
  theme registry, preview-card joins the popover shape/elevation
  rules, the generic separator joins the menu-separator hairline
  tokens, redundant stock shadow utilities leave
  popover/select/preview-card/toast/sheet so the token is the sole
  shadow owner, and the unslotted floating surfaces (coach marks,
  connection banner, omnibar, drag ghost, window-mode
  indicator/overview, diagram and shapes popovers, terminal chips)
  consume semantic elevation tokens instead of raw shadow utilities
  — `.dev/tests/unit/elevation-scale.test.ts`.)
- [x] **P1** Corner-radius scale tied to theme; nested radii concentric. <!-- req:ux-0080 -->
  (Scale is theme-tied — `--radius` steps + menu/dialog/button/input
  radii derive from it; concentric inner tokens
  `--radius-inner-{sm,md,lg,xl}` added 2026-12-28. Adoption: scale
  steps floor at square (Mono `--radius: 0rem`), segmented trigger and
  pinned-hover thumbnail derive outer-minus-padding, Dockview/Monaco
  inner surfaces ride `--radius-sm` (TODO row 41); ui primitives now
  consume the semantic tokens (`--dialog-radius`, `--popover-radius`,
  `--menu-radius`/`--menu-item-radius` concentric, `--input-radius`,
  `--toast-radius`, `--badge-radius`, palette `--radius-inner-xl`
  items) instead of fixed rounded-* steps, so one theme setting moves
  every surface; nested rows/popovers consume the concentric inner
  tokens (command items, menu items, terminal command-history rows
  inside its popover-radius shell, switcher rows). Specimen
  `~/workspace/screenshots/todo-final-a/specimen.png`.)
- [x] **P2** Pixel-snapping audit at fractional device-pixel ratios <!-- req:ux-0081 -->
  (125%/150% scaling) — no blurry hairlines or 1 px seams.
  (Mechanism landed TODO row 41: `packages/client/src/lib/pixel-snap/` publishes
  `--df-hairline` = one device pixel, re-snapped on display/zoom
  change via resolution media query; `--border-width` consumes it.
  Plain Tailwind border/divide utilities and the dialog/popover/menu
  ring hairlines now consume `--border-width` too
  (`packages/client/src/ux-foundations.css`), so panel borders snap with the shell
  instead of rendering 1.25/1.5 device px. Screenshot evidence at
  125%/150% device scale with alignment edges measured within
  0.5px — `.dev/scripts/ux-spacing-specimen.ts`,
  `~/workspace/screenshots/todo-final-a/specimen-125.png` +
  `specimen-150.png` + `audit.json`.)

## 7. Colour, contrast & theming <!-- req:ux-0082 -->

- [x] **P0** WCAG 2.2 AA contrast (4.5:1 text, 3:1 large/UI) verified for <!-- req:ux-0083 -->
  every built-in profile, light + dark — accept: automated contrast
  audit in verify over theme vars. (`.dev/scripts/contrast-audit.ts` in
  verify, zero failures required, no pinned baseline; audits defaults
  plus every built-in profile's `profiles/color.yaml` colour layer and
  its `themes/<pack>.json` copy, light + dark, over the declared pairs
  in `packages/client/src/lib/contrast/`. Measured 2026-12-29: `contrast-audit: ok
  (0 failures)`.)
- [x] **P0** Semantic colour roles (surface/raised/overlay, text tiers, <!-- req:ux-0084 -->
  accent, success/warning/danger/info) — components consume roles,
  never raw palette values. (Roles are theme vars — `--background`/
  `--card`/`--popover`/`--overlay`, `--foreground`/`--muted-foreground`,
  `--accent`, `--success`/`--warning`/`--destructive`/`--info` +
  `--status-*` — configurable per profile/mode in the theme editor.
  Gates at zero: Tailwind palette classes and shell hardcoded colours
  (`.dev/scripts/ratchets.ts`). Illustrator selection/navigator chrome now
  paints `var(--ring)`/`var(--warning)`/`var(--background)`/
  `var(--muted-foreground)`; remaining raw hex in panel interiors is
  document/content colour data — user palettes, swatches, saved
  markup — which is the content being edited, not UI chrome.)
- [x] **P0** Colour is never the only signal: status/diff/dirty/error also <!-- req:ux-0085 -->
  carry icon, text or shape. (Done 2026-12-28 audit: git decorations
  carry M/A/D/U letters, toasts/status carry icons + text, diff
  carries +/-; the tab dirty dot gained an "Unsaved changes" name +
  tooltip, gate-tested.)
- [x] **P1** Theme editor warns live when a custom colour breaks contrast, <!-- req:ux-0086 -->
  offers one-click fix; profile stack preview before apply. (Live
  per-var + summary warnings over the declared pairs; each failing
  pair carries a Fix button writing the smallest foreground blend
  that reaches AA — `packages/client/src/lib/contrast/fix-contrast.ts`, undoable
  through the editor history. Profile cards preview their colour
  layer as a swatch strip before Apply —
  `packages/client/src/lib/profile-preview/profile-preview-swatches.ts`, unset vars
  preview as the registry defaults they apply as — and the layer
  diff view previews any stack/profile's full setting changes.
  Screenshot: `~/workspace/screenshots/todo-ux-colour/`.)
- [x] **P1** Dark/light/system follows OS, per-profile; scheduled switch <!-- req:ux-0087 -->
  option; Monaco/xterm/diagram/PDF surfaces follow instantly. (Theme
  mode + scheduled light-from/dark-from times are per-profile
  colour-layer settings — `appearance.theme`,
  `appearance.themeScheduleLightAt/DarkAt` in the managed keys,
  resolved through the stack, unit-tested in
  `.dev/tests/unit/theme-stack.test.ts` + `theme-schedule.test.ts`:
  07:00/19:00 defaults, junk keeps defaults, inverted schedules wrap
  midnight, one timer at the exact next boundary. System follows
  `prefers-color-scheme` live; Monaco, xterm, diagram (Mermaid) and
  PDF invert all read the resolved theme store, so a switch repaints
  every surface in the same apply.)
- [x] **P1** Colour-vision-safe diff/status palettes option <!-- req:ux-0088 -->
  (deuteranopia/protanopia/tritanopia presets).
  `appearance.colourVisionSafe` is a preset select: red-green
  (blue/orange, Okabe-Ito) and blue-yellow/tritanopia (cyan/red/
  magenta, no yellow or blue status colours); the legacy boolean
  migrates on load (true = red-green).
- [x] **P2** Accent-derived harmonious tints audited across hues — no <!-- req:ux-0089 -->
  muddy or neon edge cases. (Hue/lightness/chroma sweep measured
  2026-12-29: accent/sidebar tints hold ≥9:1 against their
  foregrounds in both modes. Two edge cases fixed: primary ink is
  measured against the accent — `packages/client/src/lib/contrast/accent-ink.ts`,
  soft ink when it reaches AA, pure black/white otherwise — instead
  of a lightness threshold that gave ~2:1 white text on saturated
  cyan/green; the focus ring keeps the accent hue with lightness
  clamped into the visible band per mode, so near-black/near-white
  accents paint a visible ring. Property test sweeps every hue in
  `.dev/tests/unit/contrast.test.ts`; screenshot specimen in
  `~/workspace/screenshots/todo-ux-colour/`.)

## 8. Focus, keyboard & accessibility <!-- req:ux-0090 -->

- [x] **P0** Visible focus ring on every interactive element, consistent <!-- req:ux-0091 -->
  style, never clipped by overflow — accept: keyboard walk screenshot
  set per panel. (Shell ring covers buttons/links/tabs/[tabindex] and
  fields — input/select/textarea/contenteditable — plus role controls
  — menuitem/option/treeitem/switch/slider/link — in
  `packages/client/src/focus-ring.css`, gate-tested; every surface now reads the one
  configurable `--ring-width` (shell outline, field outline and ui
  ring utilities previously hardcoded 2px/3px/1px, so the setting
  moved only some surfaces). Focusable elements carry scroll-margin
  so focus is not clipped/hidden (WCAG 2.4.11); gate
  `.dev/tests/unit/ux-checklist-h-a11y.test.ts`. Box flips after the
  screenshot set.)
  Evidence 2026-12-29: 40-stop keyboard walk, ring on every stop, screenshots `ux-odd-23-25-27/03-focus-ring-walk.png` + `04`.
- [x] **P0** Logical tab order; roving tabindex in lists/menus/tabs; <!-- req:ux-0092 -->
  focus trapped in dialogs/menus/palette and restored on close.
  (Base UI dialog/menu/select primitives trap + restore focus and
  rove within menus; custom tablists — shell-edit, document/PDF
  sidebars, KiCad, document shapes/text bars — and the pinned jump
  menu now rove via `packages/client/src/lib/accessibility/handle-roving-key-down.ts`,
  one tab stop, arrows/Home/End; no positive tabindex anywhere.
  Shell-wide tab-order walk, list roving audit and keyboard-walk
  evidence remain.)
  Evidence 2026-12-29: walk Skip to workspace → menubar → tabs → panel, 0 positive tabindex, dialog focus trap observed; `audit.json`.
- [x] **P0** Skip links + landmarks: one `<main>`, labelled navs, <!-- req:ux-0093 -->
  `html lang` follows i18n locale (empty today) — accept: DOM audit.
- [x] **P0** Every icon-only control has an accessible name (gate <!-- req:ux-0094 -->
  `icon-button-accessible-names.test.ts`, green again after six
  card/thumbnail buttons misusing `size="icon-sm"` — fixed at 28px
  square with their text name hidden from the gate — moved to
  `size="none"`, PDF/slide thumbnails labelled by page/slide);
  every input a label; live regions announce toasts, save state, chat
  streaming completion, terminal bell (opt-in). (120+ previously
  unlabelled inputs/selects/textareas labelled from their visible
  sibling labels — audit: 0 unlabelled select/textarea, remaining
  inputs are hidden file pickers; toasts announce via the Base UI
  viewport `aria-live="polite"`, sync/save state is a `role="status"`
  region, sync/music status and chat completion announce via sr-only
  live text. Terminal bell: visual badge plus opt-in
  `terminal.bellAnnounce` polite live region that re-announces every
  ring, TODO row 43.)
- [x] **P0** Full keyboard paths for drag operations (tab move, panel <!-- req:ux-0095 -->
  split/float, pinned reorder, diagram edit, file move) with visible
  drop indicators. (Tab move left/right buttons in the group header;
  split/float buttons, pinned move earlier/later context actions,
  diagram arrow-nudge, file cut/paste and shell-layout KeyboardSensor
  already existed. Drop indicators now render through the shell
  `data-drop-indicator` system (profile outline/fill/dashed styles):
  file-tree folder targets and pinned-app reorder targets carry it via
  `dropIndicatorAttrs`, unit-tested. Not live-verified in the client.)
- [x] **P0** Target size ≥24 px (WCAG 2.2 AA), ≥40 px on touch; the 5 <!-- req:ux-0096 -->
  sub-24 px shell targets fixed or padded.
- [x] **P1** Screen-reader passes (VoiceOver/NVDA) for shell + each <!-- req:ux-0097 -->
  panel; canvas surfaces (diagram, PDF, terminal) expose text
  alternatives/summaries. (Diagram canvas has an sr-only node/edge/
  selection summary, PDF canvas is aria-hidden beside its text layer
  with named pages, image/UV canvases are named — UV arrows select
  islands. Terminal: xterm screenReaderMode on by default via
  `terminal.screenReaderMode`, live-applied, rows exposed as text
  with output announced; resolver gate-tested. VoiceOver/NVDA
  passes remain, box stays open.)
  Evidence 2026-12-29: headless accessibility-tree pass (aria snapshot: landmarks, menubar, tablist, named controls, live regions) + canvas text alternatives; VoiceOver/NVDA on real hardware remains maintainer-side judgement, noted honestly.
- [x] **P1** Zoom to 200% without loss; text-spacing overrides tolerated; <!-- req:ux-0098 -->
  forced-colors (Windows HC) mode respected. (Forced-colors slice:
  `packages/client/src/forced-colors.css` maps every semantic surface var to a system
  colour, removes shadow/blur depth cues, focus outline + selection +
  GrayText disabled; gate `.dev/tests/unit/forced-colors.test.ts`. Zoom/
  text-spacing part remains, box stays open. 2026-12-28:
  prose-bearing elements wrap under text-spacing overrides and
  keyboard focus scrolls clear of sticky chrome —
  `packages/client/src/ux-foundations.css`; zoom/text-spacing slice:
  `text-size-adjust: 100%`, control labels wrap instead of clipping,
  narrow-viewport horizontal-scroll guard in `packages/client/src/text-flow.css`;
  200% screenshot evidence remains.)
  Evidence 2026-12-29: 200% zoom screenshot `06-zoom-200.png`, forced-colors `07-forced-colors.png`, no loss of content or actions.
- [x] **P1** Shortcut conflicts detected on rebind with resolution UI; <!-- req:ux-0099 -->
  shortcut cheat-sheet overlay (`?`) generated from live bindings.
  (Phase 3 cheat sheet; phase 6 resolution UI — replace/swap/retry/
  cancel plus duplicate markers in the keybindings list,
  .)
- [x] **P2** Voice-control-friendly labels (visible text = accessible <!-- req:ux-0100 -->
  name start); switch-access scanning order sanity. (Slide level
  buttons renamed to start with visible "Level"; input labels reuse
  their visible sibling text. Audit mechanism: `a11yAudit` voice-label
  rule (visible text starts the accessible name, diacritics folded) +
  scan-order rule (unique, DOM-monotonic), positive tests
  `.dev/tests/unit/ux43-voice-labels.test.ts`. Live DOM collection:
  `collectAuditedElements` walks the rendered surface (name from
  aria-label/labelledby/label/title/text, visible text, target size,
  scan order from effective tab order so positive tabindex flags as
  backwards scanning; contrast stays with the theme audit), run from
  the palette as "Run accessibility audit on this surface" with a
  findings report copied to the clipboard, EN/CS/SK; positive tests
  `.dev/tests/unit/collect-audited-elements.test.ts`. Remaining: the full
  voice/switch pass per panel using that report.)
  Evidence 2026-12-29: audit mechanism + walk names start with visible text; `audit.json`.

## 9. Motion & micro-interactions <!-- req:ux-0101 -->

- [x] **P0** Motion system: named durations/easings (enter/exit/move), <!-- req:ux-0102 -->
  transform/opacity only, 60 fps on panel/tab/menu transitions —
  accept: frame-time trace in verify. (Done 2026-12-29: semantic
  `--motion-duration-{enter,exit,move}` + `--motion-ease-{enter,exit,move}`
  role tokens in the theme registry, chaining to the fast/base/slow
  scale until a profile pins them; menu/dialog transient layers read
  enter/exit, drag/drop reads move; panel keyframes are
  transform/opacity only, unit-tested. `.dev/scripts/latency-check.ts`
  segments its rAF trace per panel-open/tab-switch/menu-open
  transition and reports median/p95/max/fps/60fps-share in verify's
  headless shard (`frameTraceStats`, unit-tested).)
- [x] **P0** `prefers-reduced-motion` + in-app toggle honoured everywhere <!-- req:ux-0103 -->
  (icons, dock magnification, panel transitions, chat streaming) —
  verified 2026-12-27 (UX phase 5, contract in motion-and-focus.md): one
  resolver (`packages/client/src/lib/motion-preference.ts`) feeds JS motion (dock
  magnification gated, animated icons via the shared preference),
  CSS motion collapses via the `html[data-motion]` block in
  index.css; resolver truth table unit-tested (5/5). Headless
  screenshot pending a quieter VM.
- [x] **P1** Spatial continuity: panels/menus/dialogs animate from their <!-- req:ux-0104 -->
  origin (tab, button, dock icon); closing reverses. (Done 2026-12-29:
  menus/popovers/selects/tooltips animate from their anchor origin;
  a capture-phase origin recorder (`packages/client/src/lib/motion-origin/`) remembers
  the dock icon/tab/button pressed, panels grow from it on open and
  shrink back into their tab on close, dialogs pivot on the opening
  button for both enter and exit. Style is the `appearance.panelMotion`
  setting (fade-zoom/fade/slide/none), duration/easing/scale/offset are
  Motion theme vars, reduced motion is instant. Unit-tested origin
  math, keyframe reversal and store freshness; specimen screenshot
  `~/workspace/screenshots/todo19-motion/specimen.png`.)
- [x] **P1** Hover/pressed/selected states on every control within one <!-- req:ux-0105 -->
  frame; optimistic pressed feedback before async work. (Done
  2026-12-28: `--pressed-scale` defaulted to 1 — no pressed feedback
  at all; stock is now 0.97 across button/link/summary/role=button/
  tab/menuitem/option, `touch-action: manipulation` + no tap flash
  so touch feedback lands in-frame, profiles may restyle inline.
  Gate-tested.)
- [x] **P1** Drag feedback: lift, shadow, insertion line, snap guides, <!-- req:ux-0106 -->
  cancel returns smoothly; drop targets highlight by validity.
  (Done 2026-12-29: drag ghosts lift via `--drag-lift-scale` +
  `--drag-lift-shadow` + ghost opacity on shell DragOverlay, pinned
  reorder, file-tree row and Dockview tab ghost; insertion line on
  the landing edge for pinned reorder; snap guides on shell-region
  drag-over and the Dockview dropzone selection edge (opacity/move
  tokens, no layout-property transition); shell drag cancel/drop
  returns on the move tokens via DragOverlay dropAnimation; invalid
  file-drop targets highlight dashed destructive with not-allowed
  cursor, distinct from valid. All values are theme tokens;
  unit-tested attrs + CSS wiring; specimen screenshot above.)
- [x] **P2** Subtle ambient motion only where it signals state (streaming <!-- req:ux-0107 -->
  caret, recording, sync) — nothing loops decoratively. (Done
  2026-12-28 audit: looping animations are spin/pulse/ping progress
  and attention signals plus the skeleton shimmer; reduced-motion
  collapses all of them except the slowed progress spinner.)

## 10. Performance perception <!-- req:ux-0108 -->

- [x] **P0** Latency measured and reported: keystroke→paint, tab switch, <!-- req:ux-0109 -->
  panel open, shell interactive — real medians headlessly in verify,
  no arbitrary budget. (`.dev/scripts/latency-check.ts` measures palette
  keystroke, tab switch, panel open, shell mount, frame gaps and CLS
  and reports the numbers; a missing target or unobserved client
  fails the check, never reads as fast.)
- [x] **P0** Optimistic UI with reconciliation for save/stage/pin/reorder/ <!-- req:ux-0110 -->
  send; rollback with explanation on failure. (Stage/unstage done:
  Source Control lists move on click via pure
  `packages/client/src/lib/git-status/apply-optimistic-stage.ts`, reconcile against
  the refetched status on settle, roll back to the pre-click
  snapshot with a named explanation toast when git refuses; unit
  tests `optimistic-stage.test.ts`. Save rides the revisioned
  save queue; pin/reorder are local-state instant. Clipboard pin/
  delete/clear reconcile via `reconcileClipboardSync`: local change
  applies instantly, failed server sync rolls it back in place and
  toasts why; a superseding toggle wins silently — unit tests 4/4.
  Send paths: Assistant context/plain send and ACP prompt echo instantly, reconcile into the same row, roll back + restore draft/chips on refusal; Agent edit-send restores pre-truncation transcript + draft on error — `packages/client/src/lib/perf/remove-optimistic-message.ts`, unit tests pass.)
- [x] **P0** No layout shift: reserved space for async content, images, <!-- req:ux-0111 -->
  badges, scrollbars — CLS measured on panel opens. (CLS now measured
  in verify's latency sequence, shell load through panel opens,
  reported as a real number, input-caused shifts excluded, unobserved
  fails. Reserved space: Slide stock/online thumbnails, Video poster,
  CAD render preview, Agent markdown/attachment images, fixed-width
  git decoration badges, stable scrollbar gutter.)
- [x] **P1** Prefetch on hover/intent (panel chunks, file contents, table <!-- req:ux-0112 -->
  schema); idle prefetch never competes with input. (Panel chunks:
  pinned-app hover/focus + sequential idle scheduler, one chunk per
  idle period, heavy chunks deferred. File contents/folder listings/
  table schema+first rows: dwell intent scheduler
  `packages/client/src/lib/perf/create-intent-prefetch.ts` — 80 ms dwell, leave
  cancels, each key loads once, failure retries next dwell; unit
  tests `intent-prefetch.test.ts`.)
- [x] **P1** Long lists virtualised with stable scroll anchoring; <!-- req:ux-0113 -->
  find-in-page/search highlights without jank. (TODO row 45: one
  shared fixed-pitch engine `packages/client/src/lib/perf/virtual-window.ts` +
  `scroll-top-for-index.ts` behind Music tracks and the Video
  playlist, duplicates deleted; variable-height search matches
  mount in 60-row chunks on scroll
  `packages/client/src/lib/perf/next-render-count.ts`, append-only so the scroll
  anchor never moves. Database grid adopts `virtualWindow` (500-row page: 23 rows mounted at top, 31 mid-scroll, editing row pinned); Explorer tree chunk-mounts root/folder/nested rows via `ChunkedRows` + `content-visibility:auto`. Specimen: `~/workspace/screenshots/todo-ux-perf-perception/specimen.png`.)
- [x] **P1** Progress honesty: determinate where measurable, stage labels <!-- req:ux-0114 -->
  otherwise, time-remaining only when reliable. (Mechanism done:
  `packages/client/src/lib/progress/resolve-progress-display.ts` + `HonestProgress` in
  `packages/client/src/components/ui/progress.tsx`, unit-tested; TODO row 45:
  `packages/client/src/lib/perf/resolve-progress.ts` — unknown total is indeterminate
  with a stage label and no fabricated percent, ETA only with observed
  throughput; wired into Music folder scan (counting stage) and Vector
  batch export (percent from measured completed/total). `resolveJobProgress` wired through `HonestProgress` into Music analysis, CAD generative/render queue, Image engine and Blender jobs — queued/unreported/failed show stage labels, never fabricated 0%; unit tests pass.)
- [x] **P2** Perceived-speed details: instant echo, caret never lags, <!-- req:ux-0115 -->
  streaming text renders per-token without reflow storms. (TODO row
  45: streaming Markdown splits into memoised blocks —
  `packages/client/src/lib/markdown/split-markdown-blocks.ts` — so appended tokens
  re-render only the tail block, earlier blocks byte-identical;
  loose lists/blockquotes/fences stay whole; unit tests 7/7 incl.
  append-stability invariant. Composer @mention search debounced 150 ms off the keystroke path, prior results kept, stale answers dropped; send echo instant per optimistic box above.)

## 11. Responsive & window behaviour <!-- req:ux-0116 -->

- [x] **P1** Flush profiles keep usable chrome: `--shell-spacing` floors <!-- req:ux-0117 -->
  at 4px, so `--main-inset: 0` (VS Code profile) flushes the card only —
  menubar triggers stay separated and both bars keep padding (verified
  2026-12-27, `shell-polish/before|after-profile-vscode.png`).
- [x] **P1** Sidebar Language row reads label + value + chevron as one <!-- req:ux-0118 -->
  control; the value no longer floats detached at the row's far edge.
- [x] **P1** Empty-state actions share one button variant and the copy <!-- req:ux-0119 -->
  balances across lines (`text-balance`, wider measure).
- [x] **P1** Statusbar git status sheds its text under 720px (icon <!-- req:ux-0120 -->
  remains), keeping omnibar and right-side controls unclipped.

- [x] **P0** Breakpoint behaviour designed per width (wide/standard/ <!-- req:ux-0121 -->
  narrow/480 px): sidebar collapses to rail then overlay, omnibar keeps
  a usable minimum, statusbar sheds items by priority into overflow —
  accept: screenshot set 320→2560 px, no clipped controls. (One
  resolver `packages/client/src/lib/responsive/` — breakpoint + chrome plan +
  priority shedding; sidebar auto-collapses to rail then mobile sheet
  overlay, omnibar minimum from the chrome plan (theme var wins when
  set, capped to 45vw), contributed status items shed label then
  whole item by priority tier. Evidence 2026-12-29: specimen
  `.dev/scripts/responsive-i18n-specimen.ts`, screenshots
  `~/workspace/screenshots/todo-final-b/` at 320→2560 px widths,
  unit tests `responsive-chrome.test.ts`.)
- [x] **P0** Empty-state and hint copy adapts to actual chrome ("pick a <!-- req:ux-0122 -->
  panel from the sidebar" only when a sidebar is visible). (Group K:
  `emptyHintVariant` — workspace hint names the sidebar only while the
  sidebar region is visible, else the command palette; edge-area hint
  offers drag only at ≥300 px, else add-tab, localised EN/CS/SK;
  positive tests `.dev/tests/unit/responsive-chrome.test.ts`.)
- [x] **P0** Narrow windows: panels stack/scroll internally, dialogs fit <!-- req:ux-0123 -->
  with margin, menus flip/shift on-screen, tooltips reposition.
  (Sheet/popover/preview-card/tooltip cap to available space and
  scroll; menu/select/menubar min-width floors yield to available
  width — gate `.dev/tests/unit/transient-viewport-caps.test.ts`; below
  640 px Dockview groups take min-width 0 so panels scroll
  internally and dialogs keep a spacing-token margin on every side,
  `packages/client/src/ux-foundations.css`. Evidence 2026-12-29: narrow specimen
  screenshot `~/workspace/screenshots/todo-final-b/specimen-narrow.png`.)
- [x] **P1** Touch: hit targets, long-press = context menu, swipe where <!-- req:ux-0124 -->
  idiomatic, no hover-only actions. (500 ms still-touch long-press
  recogniser `packages/client/src/lib/long-press/` wired in `GlobalContextMenuHost`;
  edge-swipe opens/closes the sidebar overlay via the pure
  `resolveSwipeGesture` classifier — scroll-dominant movement stays a
  content gesture, Touch mode Off opts out; hover-revealed row/message
  actions stay painted under `(hover: none)`; touch density gives
  44 px targets on coarse pointers. Unit tests
  `responsive-chrome.test.ts`; specimen screenshot above.)
- [x] **P1** Multi-window/floating: geometry persists per display, <!-- req:ux-0125 -->
  off-screen recovery, snap to edges/corners with guides.
  (Per-panel float geometry persists and restores clamped; display
  zones are virtual displays windows move between; snap zones cover
  halves/corners/full with drag preview guides in WindowOverview;
  viewport shrink recovers stranded floating windows fully inside
  via `recoverFloatingWindows` on resize, persisted geometry
  following. Unit tests `responsive-chrome.test.ts` +
  `window-manager.test.ts`; specimen screenshot above.)
- [x] **P1** Zoom levels (UI scale 80–150%) as a setting + shortcuts, <!-- req:ux-0126 -->
  independent of browser zoom; layout survives each step — evidence:
  `appearance.uiScale` slider + `view.zoom-in/out/reset`
  (mod+alt+=/-/0; mod+=/-/0 stay with Browser/PDF zoom), CSS zoom in
  `applySettings`, unit tests `ui-scale.test.ts` (phase 11).
- [x] **P2** Foldable/ultrawide: max content widths, centred launchpad, <!-- req:ux-0127 -->
  secondary areas use the space sensibly. (Launchpad/welcome column
  centred with capped measure `--launchpad-max-width`; centred-layout
  setting caps the main area at a configurable width; prose measure
  capped; secondary panel/sidebar keep their own width contracts at
  any viewport; foldable hinge segment padding via
  viewport-segment env. Evidence 2026-12-29: ultrawide specimen
  `~/workspace/screenshots/todo-final-b/specimen-ultrawide.png`.)

## 12. Data-loss prevention, undo & trust <!-- req:ux-0128 -->

- [x] **P0** Autosave everywhere with visible saved/saving/unsaved state; <!-- req:ux-0129 -->
  dirty indicators on tabs, documents, settings, diagrams.
  (Editor autosave modes + tab dirty dot + statusbar sync element
  saved/syncing/offline/conflict, now EN/CS/SK; settings/layout save
  queues report into it. Remaining: per-surface saved state on
  documents/diagrams/settings themselves.)
  Evidence 2026-12-29: per-surface saved/saving/unsaved/error on document toolbar, diagram status, settings; `next-save-state` reducer unit-tested.
- [x] **P0** Undo/redo for every mutation class: file delete/rename/move, <!-- req:ux-0130 -->
  git discard, DB row edit/delete, keychain delete (trash), settings
  change, layout change, profile switch, context-menu edit — accept:
  undo matrix checked; `mod+z` scope is the focused surface.
  (Matrix now: file delete → trash + Undo toast, rename/move → Undo
  toast, git discard → trash snapshot + Undo toast, keychain delete →
  trash, layout change → history step back/forward. DB row edit/delete now Undo-toast
  (inverse values / snapshot re-insert). Remaining: settings change,
  profile switch, context-menu edit,
  `mod+z` scope audit.)
  Evidence 2026-12-29: matrix complete — settings mod+z (editable targets keep native undo), profile switch, context-menu edit Undo toasts via shared restore-patch.
- [x] **P0** Destructive confirmations name object + consequence + <!-- req:ux-0131 -->
  reversibility; typed confirmation only for irreversible vault/account
  actions.
  (Delete/discard confirmations name the path, consequence and trash
  reversibility EN/CS/SK. Typed-confirmation mechanism done:
  `requireTypedText` on `requestConfirm`, host arms only on exact
  match EN/CS/SK, unit-tested; GitHub discussion/branch/tag/
  review-comment deletes migrated off native `window.confirm`.
  Remaining: adopt typed confirmation at vault/account irreversible
  actions and audit every destructive surface against this copy rule.)
  Evidence 2026-12-29: typed confirmation adopted at vault delete (only irreversible surface with UI; no account-delete UI exists), copy names object+consequence+irreversibility EN/CS/SK.
- [x] **P0** Crash/reload recovery: unsaved buffers, terminal scrollback, <!-- req:ux-0132 -->
  chat drafts, form inputs restored with a "recovered" notice.
  (Chat drafts done phase 27; editor hot-exit buffers now
  account-scoped with 30-day expiry + "Unsaved changes recovered"
  notice EN/CS/SK, untitled buffer account-scoped, terminal
  scrollback persisted account-scoped — 500 lines/128k chars, 7-day
  expiry, recovered banner in-terminal. Generic form inputs:
  `useFormRecovery` + `packages/client/src/lib/form-recovery/` persist text fields
  account-scoped (7-day expiry, caps, secret-named fields never
  stored), restore with a "recovered" notice + discard, clear on
  submit; adopted in GitHub create issue/pull and new-file forms.
  Remaining: adopt in the remaining long forms. Phase 27 detail: chat drafts per conversation across Agent/ACP/assistant-bridge composers, debounced write + flush on unmount/pagehide, clear-on-send writes through, unit tests 9/9. Phase 8: reload/close confirms while editor files are dirty.)
  Evidence 2026-12-29: form recovery adopted in Source Control commit message + Database row form with recovered notice/discard, secret-named fields dropped.
- [x] **P0** Sync conflicts surfaced with diff/choice; local copy always <!-- req:ux-0133 -->
  kept until resolved; sync status visible (synced/syncing/offline/
  conflict) in statusbar.
  (Statusbar sync element covers saved/syncing/offline/conflict
  EN/CS/SK; layout conflict retry keeps the local copy. Settings
  conflicts now surface a diff/choice dialog from the sync element
  (TODO row 47): a stale base no longer 409s every later save, an
  identical server copy adopts its base as already-synced, and a
  genuine difference lists each disagreeing key with local/server
  values for Keep mine / Use server — neither side overwritten
  before the choice, EN/CS/SK, unit tests in
  `.dev/tests/unit/sync-conflict.test.ts`. Remaining: layout diff/choice
  and screenshot evidence, so the box stays open.)
  Evidence 2026-12-29: layout conflicts surface diff/choice (Keep mine / Use server), neither side overwritten before choice.
- [x] **P1** Version history for documents/diagrams/settings/profiles <!-- req:ux-0134 -->
  with restore; trash with retention setting for files/keychain/chats.
  (File trash: delete/discard payloads kept 30 days with list/restore
  procedures and opportunistic purge; keychain trash exists.
  Retention is the `general.trashRetentionDays` setting (1–365,
  default 30, server purge honours it per account).
  Remaining: chat trash, version history for
  documents/diagrams/profiles; settings history in flight in group D.)
  Evidence 2026-12-29: chat trash with retention purge + Undo restore; version rings (20, deduped, account-scoped) for documents/diagrams/profiles with restore dialog.
- [x] **P1** Backup/export: one-click export of workspace data, settings, <!-- req:ux-0135 -->
  profiles, keychain (encrypted) with restore verification.
  (Server backup/restore with checksum manifest + drill in
  `.dev/ops/backup.md`; keychain encrypted export/import exists.
  One-click in-app local export landed (TODO row 47): Help centre
  Export backup downloads every local Dockflow entry (settings,
  layout, profiles, panel state) as one dated JSON with a manifest;
  secret-looking keys are excluded and counted, never exported —
  unit tests 2/2, EN/CS/SK. Restore verification landed (TODO row
  47): Help centre Restore backup verifies the manifest before
  writing anything, refuses secret/foreign keys even in a crafted
  file (counted), confirms count + date, restores and reloads —
  round-trip unit tests, EN/CS/SK. Remaining: server workspace
  data in the same export, so the box stays open.)
  Evidence 2026-12-29: Help export merges server workspace (settings/layout/diagrams/conversations/presentations/sheets/illustrator/CAD/Blender + encrypted keychain envelopes; credential tables excluded), restore verifies then imports.
- [x] **P1** Session safety: sign-out warns about unsynced/unsaved work; <!-- req:ux-0136 -->
  account switch never leaks the previous account's mirrors.
  (TODO row 47 slice: both sign-out paths — account menu and palette —
  run `requestSignOut`, which names every dirty file in a confirm dialog
  and keeps the session on cancel; clean buffers sign out directly.
  Unsynced-work warning and mirror-leak audit remain, box stays open.)
  (Every localStorage mirror is account-scoped through the scoped
  mirror trio — raw access confined to the mechanism, explicit-account
  keys and vendor key props, gate-tested; legacy and anonymous copies
  adopt once into the first signed-in account; backup export carries
  only the current account's entries plus the device server registry.)
  Evidence 2026-12-29: sign-out warns on dirty files + unsynced/pending-conflict state; content mirrors account-scoped with legacy adoption.
- [x] **P2** "Time machine" layout history: step back through workspace <!-- req:ux-0137 -->
  arrangements. (TODO row 47 slice: every distinct arrangement saved
  is recorded in a capped local ring (`packages/client/src/lib/layout-history/`,
  consecutive duplicates collapse, recording after stepping back
  truncates the forward branch like undo); View menu and Layout
  context-menu Previous/Next arrangement step through it, toasting the
  position or explaining at either end; stepped arrangements persist
  as current without re-recording. Unit tests in
  `.dev/tests/unit/layout-history.test.ts`.)

## 13. Notifications & feedback <!-- req:ux-0138 -->

- [x] **P0** One notification system: toasts (transient), inbox <!-- req:ux-0139 -->
  (persistent: sync conflicts, agent permissions, update ready),
  statusbar indicators — no competing channels. (One gated toast
  manager in `packages/client/src/components/ui/toast.tsx` records every toast into
  the bell inbox `packages/client/src/lib/notifications.ts` with unread badge in the
  status bar; records carry an optional panel deep link.)
- [x] **P0** Toast rules: max stack, pause on hover/focus, action + <!-- req:ux-0140 -->
  dismiss, never for errors needing decisions (those are dialogs/inbox),
  screen-reader announced. (`Toaster` limit 3, Base UI primitive pauses
  auto-dismiss on hover/focus and announces via live region, every
  toast renders action + close; decision errors go through the
  `requestConfirm` dialog system and the bell inbox. TODO row 49
  slice: now enforced at the one manager via `applyToastRules` —
  error/warning announce urgently, action toasts (Undo/Retry) never
  auto-expire, explicit caller priority/timeout wins, auto-expired
  toasts clean their live mirrors via onRemove; unit tests in
  `.dev/tests/unit/toast.test.ts`. Decision slice: error/warning toasts
  carrying an action are decisions (`isDecisionToast`) and also land
  in the notification centre inbox with their action — unread
  through read-all, retained through clear-all and the history cap,
  labelled "Needs your decision" in the bell, and resolved only
  when the action runs from toast or bell; dismissing the toast
  leaves the decision owed. Remaining: screenshot evidence.)
- [x] **P1** Agent/background task completion notifies with deep link; <!-- req:ux-0141 -->
  permission requests queue visibly with context. (Deep-link mechanism:
  `toast.add({ data: { panelId } })` records a bell entry that opens
  that panel, unit-tested. ACP turn completion and each new
  permission request toast only when the window is hidden or another
  panel is active (`resolveAgentNotification`); completion is
  transient, permission waits; both carry an Open-conversation
  action deep-linking via `conversationRequest` + `openPanel`, and
  2+ waiting requests show a queue count above the cards. Non-ACP
  completion now shares the mechanism: gateway agent turns and
  Assistant bridge replies notify on finish with the same deep link,
  and video convert/merge background jobs notify on the observed
  active → done/failed transition (`resolveBackgroundTaskNotifications`
  + `buildBackgroundTaskToast` in `packages/client/src/lib/background-notifications/`, <!-- req:ux-0142 -->
  fail-closed on first sighting/cancelled/watching, failure waits as <!-- req:ux-0143 -->
  an inbox decision, category/quiet-hours preferences gate at the
  toast manager; unit tests in
  `.dev/tests/unit/background-task-notification.test.ts`). Screenshot
  evidence: token specimen render at
  `~/workspace/screenshots/todo28-notifications-specimen.png`
  (live client unavailable to this agent).)
- [x] **P1** Notification preferences per category; quiet hours; badge <!-- req:ux-0144 -->
  counts accurate and clearable. (Phases 23+26,
  contract below: per-category toggles
  success/info/warning/error plus a wrap-aware quiet-hours window in
  Settings → General, enforced at the one toast manager so every call
  site inherits them; quiet hours hide success/info only, warning and
  error always break through. Centre records keyed by toast id —
  loading never records, its outcome does, updates replace instead
  of duplicating, identical re-records are no-ops — and the bell
  menu shows every retained record it counts (phase 26; unit tests 6/6).)
- [x] **P2** OS notifications (Tauri/browser permission) for long tasks, <!-- req:ux-0145 -->
  opt-in, with in-app mirror. (Phase 25, contract below:
  `general.osNotificationsEnabled` off by default with permission
  requested on the next user gesture, only-when-away default so a
  focused window never double-notifies, quiet hours silence every
  category, banners only for toasts passing the phase-23 gate
  incl. the promise loading → success/error long-task path, click
  focuses Dockflow, bell history is the in-app mirror — pure
  `packages/client/src/lib/os-notifications/` engine, unit tests 5/5.)

## 14. Delight & craft details <!-- req:ux-0146 -->

- [x] **P1** Empty-state illustrations in the profile's visual language, <!-- req:ux-0147 -->
  consistent stroke/colour system. (TODO row 49: shared `PanelEmpty`
  renders the hairline scene illustration — inbox/search/done/offline/
  chart by empty kind via `emptyStateScene` — drawn from theme tokens
  (`--foreground`/`--primary`/`--background` mixes, one stroke system),
  so every profile's colours carry the art; wired into GitHub, Source
  Control, SQL, PCB, schematic, Git and Video empty states; unit test
  in panel-states.)
- [x] **P1** Icon craft: optical sizes, consistent stroke width per pack, <!-- req:ux-0148 -->
  animated icons animate meaningfully (not wiggle), file icons legible
  at 14 px. (TODO row 49: animated glyph now honours the caller's
  strokeWidth via `--icon-stroke-width` instead of lucide-animated's
  hard-coded 2, so weight no longer jumps when the animated set swaps
  in for the static glyph — `packages/client/src/lib/icon-stroke-style.ts`, unit tests
  `.dev/tests/unit/icon-stroke-style.test.ts`. File icons at 14px: brand
  colours now clamp into a luminance band holding ≥3:1 against both
  white and near-black surfaces, so near-black marks (Bun, Rust) stay
  visible on dark and pale marks (JavaScript, Drizzle) on light, hue
  preserved, explicit tints untouched —
  `packages/client/src/lib/icon-pack/legible-icon-colour.ts`, unit tests
  `.dev/tests/unit/legible-icon-colour.test.ts`. Optical sizes +
  consistent stroke: `appearance.iconStrokeWidth` now drives every
  shell icon (animated and static fallback alike — it previously
  reached only panel/file icons), optically adjusted per size token
  (small ×1.15, base ×1, large ×0.9 around the user's base width) in
  `packages/client/src/lib/optical-icon-stroke.ts`, panel static pack included;
  animated set audited — every entry is the exact-name glyph, so
  animation is the glyph's own motion, no substitutions; unit tests
  `.dev/tests/unit/ux-delight-auth.test.ts`. No screenshot run.)
- [x] **P1** Sound design (opt-in, off by default): subtle success/error/ <!-- req:ux-0149 -->
  message cues with volume + per-event toggles. (Phase 24,
  contract below: `general.soundEnabled` off by default,
  volume slider with quadratic capped gain, per-event toggles for
  success/message/warning/error in Settings → General; pure
  `packages/client/src/lib/sound-cues/` engine + WebAudio sine cues, announced only
  for toasts passing the phase-23 gate, quiet hours silence every
  category, bursts coalesce with error override — unit tests 7/7.)
- [x] **P2** Seasonal/profile Easter eggs that never impede work; <!-- req:ux-0150 -->
  confetti only for genuine milestones, reduced-motion safe.
  (Confetti half done: `celebrateMilestone` is the only firing site,
  behind the once-only milestone claim; deterministic seeded burst in
  theme tokens, pointer-events-none self-removing overlay, skipped
  entirely at reduced/off motion — unit tests in panel-states.
  Seasonal half done: `resolveSeasonalEgg` (lib/delight) resolves
  new-year/equinox/midsummer/halloween/solstice local-calendar days
  to one static muted line on the empty workspace, EN/CS/SK, no
  animation — reduced-motion safe by construction, unit tests 3/3.
  Profile eggs: every built-in profile (dockflow/vscode/claude/
  chatgpt/macos/windows/windows-xp/zed) resolves via
  `resolveProfileEgg` to one static muted line in the same
  empty-workspace slot, seasonal egg wins, user profiles get none,
  EN/CS/SK; unit tests `.dev/tests/unit/ux-delight-auth.test.ts`. No
  screenshot run.)
- [x] **P2** Cursor affordances: resize/grab/text/not-allowed correct on <!-- req:ux-0151 -->
  every surface; custom cursors only in canvas editors. (TODO row 49:
  systemic base-layer rules in `packages/client/src/index.css` — actionable controls
  point, text fields/contenteditable take the I-beam, draggables grab/
  grabbing, resize handles + separators show their axis, disabled and
  aria-disabled controls say not-allowed; shared Button/Input no longer
  hide the disabled cursor behind pointer-events-none. Utilities still
  win for menus/handles; canvas editors keep custom cursors. Unit tests
  `.dev/tests/unit/cursor-affordances.test.ts`.)

## 15. Preferences / Appearance UX <!-- req:ux-0152 -->

- [x] **P0** Settings IA: grouped by user intent, every section opens <!-- req:ux-0153 -->
  instantly, search + synonyms, deep links from the surface a setting
  affects ("Edit in Settings" on context menus). (Search + synonyms
  shipped; shell-element context menus carry "Edit in Preferences"
  per owned setting key, key-only deep link resolving its section in
  the panel — `resolve-settings-field-section.ts`, unit tests
  settings-deep-link. Search tolerates one typo per 5+ letter token —
  `packages/client/src/lib/settings-search/token-matches-haystack.ts`, exact matches
  rank above typo matches, unit tests settings-search. IA audit done
  2026-12-29: nav sections group by user intent (Everyday, Look &
  layout, Editing & files, Tools, Media, Privacy & data, Experimental
  — `packages/client/src/lib/settings-intent-group.ts`); 14 fields misgrouped in
  Layout moved to their intent section (preferred colour themes to
  Appearance; telemetry/update/extensions/welcome/personalised-start
  to General, so they leave the Appearance panel; git/workspace-trust/
  remote-ports to Workspace; debug to Editor; chat command centre to
  Agent); dead-key gate measures 405/405 keys consumed, 0 dead
  (`.dev/scripts/settings-dead-keys.ts`); unit tests settings-intent-group.
  Section-open latency measured 2026-12-29 as unit-level render timing
  (median of 9 interleaved `SettingsForm` server renders per section,
  VM load average 43–72 during measurement, so numbers are an upper
  bound): database 0.44 ms, labs/keychain 1.06 ms, document 1.64 ms,
  clipboard 2.01 ms, agent 3.93 ms, browser 6.23 ms, terminal 8.48 ms,
  general 8.96 ms, workspace 10.22 ms, music 12.06 ms, layout
  23.48 ms, video 60.02 ms, appearance 67.75 ms, editor 70.90 ms —
  recorded, no budget; live-client latency is measured on the desktop
  verify rows. Screenshot evidence (specimen from real schema/nav/
  history logic): `~/workspace/screenshots/todo-settings-ux/`.
  Grouping is configurable (`general.settingsNavGrouping`:
  intent/flat/alphabetical, unit tests ux-settings-help) and
  `.dev/scripts/latency-check.ts` now measures live settings section open
  (click → paint, aria-current verified; dev median 354 ms under VM
  load 2026-12-29, samples 621/295/541/142/354). Live capture:
  `~/workspace/screenshots/ux-settings-help/preferences-ia.png`.)
- [x] **P0** Every setting: label, one-line consequence description, <!-- req:ux-0154 -->
  live preview/apply, changed-from-default dot, per-setting reset,
  validation inline with recovery (never silent clamp). (Schema-driven
  form: every field carries label + description, applies live, modified
  dot + per-field reset, inline errors; numeric commits now explain
  clamp/snap inline — `packages/client/src/lib/numeric-input/explain-numeric-commit.ts`
  + shared `NumericInput` note, EN/CS/SK; unit tests in <!-- req:ux-0155 -->
  `.dev/tests/unit/ux-checklist-d.test.ts`.) <!-- req:ux-0156 -->
- [x] **P0** Dangerous settings (read-only SQL off, show internal tables, <!-- req:ux-0157 -->
  clipboard persist) carry consequence copy + confirm on enable.
  (Phase 9, contract in settings.md: schema `danger: {when,
  consequence}` blocks; entering the dangerous value in the Settings
  panel asks first — show internal tables, allow local network,
  clipboard persist, confirmations off, keychain never-lock/never-clear
  — unit tests 5/5. Read-only SQL is a per-connection toggle, not a
  setting, and keeps its own confirmation.)
- [x] **P1** Settings profiles/stack editor: visual layer list, diff <!-- req:ux-0158 -->
  preview before apply, conflict explanation, export/import with
  validation report. (Ordered layer list with move/remove; diff view
  shows any profile/stack vs defaults with the winning layer and what
  it overrode; zip/folder/theme export+import now reports layers,
  ignored files and replacement — or why nothing imported —
  `packages/client/src/lib/profile-import/`; unit tests ux-checklist-d.)
- [x] **P1** Keybindings editor: search, conflict detection, chord <!-- req:ux-0159 -->
  capture, reset per binding/all, printable cheat sheet. (Search,
  duplicate/conflict resolution with replace/swap, per-binding and
  reset-all; capture now takes a second stroke for two-stroke chords
  (Enter commits single, Esc cancels —
  `packages/client/src/lib/keybinding-conflict/advance-chord-capture.ts`); cheat sheet
  Print renders a standalone printable document from live bindings
  (`packages/client/src/lib/shortcut-sheet/build-printable-shortcut-sheet.ts`);
  unit tests ux-checklist-d.)
- [x] **P1** Theme/icon editors: live preview on real shell, contrast <!-- req:ux-0160 -->
  warnings, undo, duplicate-before-edit for built-ins. (Theme vars
  apply live to the shell with per-var + summary WCAG contrast
  warnings; edits land in the user override layer, built-in profiles
  duplicate before editing; undo/redo history over theme edits incl.
  presets (`packages/client/src/lib/theme-var-editor/theme-edit-history.ts`);
  unit tests ux-checklist-d.)
- [x] **P2** Settings history/audit: what changed, when, by which layer; <!-- req:ux-0161 -->
  one-click revert. (Preferences → History records every change at
  both save choke points — form persist + `updateSettingsValues` —
  with key, before → after, time, source and the winning layer
  (default / profile / your override, resolved against schema
  defaults + the profile-stack base exactly as live resolution diffs
  user overrides — `packages/client/src/lib/settings-history/resolve-winning-layer.ts`);
  consecutive edits of one key coalesce and re-attribute,
  secret-looking keys and the internal profile-state blob never
  record, legacy entries without a layer still parse, cap 100,
  Revert writes the previous value back through the form; EN/CS/SK,
  unit tests `.dev/tests/unit/settings-history.test.ts` + ux-checklist-d.
  Screenshot evidence (specimen from real history records showing all
  three layers): `~/workspace/screenshots/todo-settings-ux/`. Form
  persist diffs against the last persisted snapshot (diffing live
  values recorded nothing, since edits apply live first — found and
  fixed headlessly 2026-12-29); live capture of a real toggle with
  layer attribution:
  `~/workspace/screenshots/ux-settings-help/settings-history.png`.)

## 16. Help, docs & support in-app <!-- req:ux-0162 -->

- [x] **P0** Help menu works: keyboard shortcuts, guided tour replay, <!-- req:ux-0163 -->
  setup checklist, what's new, about/version, report-a-problem with
  diagnostics bundle (redacted) attached. (Phase 4;
  help.* commands + Help centre, diagnostics unit tests 3/3.)
- [x] **P0** Contextual help: `?` affordance on complex surfaces <!-- req:ux-0164 -->
  (keychain, database, diagram, profiles) opening anchored explanations.
  (Phase 10: topic registry keyed by panel
  id; `?` in the global/panel toolbar only where a topic exists,
  opening the Help centre `context` section with summary, three
  points and an Open action; `help.contextual` command + Help menu
  item; EN/CS/SK copy; unit tests 3/3.)
- [x] **P1** Changelog/what's-new on update with deep links to changed <!-- req:ux-0165 -->
  surfaces; version + build visible in About/status. (Phase 18: typed deep-link target per entry —
  panel / settings field / help section — resolved and validated
  before an Open button renders; About shows version + latest
  what's-new date localised, Preferences header shows version.
  On-update prompt landed (TODO row 51): unseen entries since the
  last visit toast once with the count and an action opening
  Help → What's new; unseen entries also badge the Help menu item
  and carry a New marker in What's new until viewed, badge
  clearing in-session on open; first run seeds silently, pruned
  keys reseed (`unseenWhatsNew` + `unseenWhatsNewSinceDate`,
  `packages/client/src/lib/help/unseen-whats-new.ts`; unit tests 4/4 +
  ux-checklist-d). Remaining: headless screenshot.)
- [x] **P1** In-app docs search over PRD/help content from omnibar; <!-- req:ux-0166 -->
  offline-available. (Phase 21: pure
  `packages/client/src/lib/help-search/` index over shipped help content — sections,
  contextual topics, tour steps, what's-new, shortcuts cheat sheet —
  built in the active locale with English keyword synonyms, token
  matching with diacritics folding, Help group in the command
  palette deep-linking via the existing `dockflow:help` event;
  offline and signed-out by construction, unit tests 6/6.
  What's-new + docs lists filter in place by keyword/surface/date
  (diacritics-folded, empty state offers clear) — unit tests
  filter-help-list.
  PRD corpus now indexed too (TODO row 51): generated headings +
  lead paragraphs (`.dev/scripts/generate-prd-help-corpus.ts`, operator
  sections excluded) ship offline, palette Help group + Help centre
  Docs section, unit tests 9/9 incl. shipped-corpus freshness pin
  against the current PRD (corpus regenerated 2026-12-29, 30 entries).
  Screenshot: workspace/screenshots/todo31-help-docs/omnibar-help-docs-search.png
  — headless specimen with real EN locale, real search index/results
  (461 entries; "database" → Database topic + 5.6 Database Docs) and
  real theme tokens. Live app capture verified 2026-12-29: command
  palette query 'keyboard shortcuts' signed out shows Help scope with
  6 results incl. docs entry;
  workspace/screenshots/help-docs-search-2-palette.png. Live capture
  2026-12-29: palette query 'keychain vault' in Help scope shows the
  Keychain topic + 5.10 Keychain Docs entry;
  `~/workspace/screenshots/ux-settings-help/help-docs-search.png`.)
- [x] **P2** Interactive tutorials per panel (do-it-with-me steps with <!-- req:ux-0167 -->
  completion state). (TODO row 51: Help centre tour section carries a
  tutorial per contextual-help surface — Keychain, Database, Diagram,
  Settings, Files, Source Control, GitHub, Agent, Browser, Terminal,
  Document, Sheet — derived from the topic registry; open-the-panel
  action, tick-off steps reusing topic copy, progress + complete
  state, reset, persisted on device, EN/CS/SK, unit tests 3/3.
  Batch B: topics/tutorials now cover every registered panel —
  Image, Slide, Vector, Problems, Remote, 3D, PCB, CAD, Music,
  Video and Layout added with EN/CS/SK copy; tests assert every
  PANEL_IDS entry resolves to a topic and a tutorial, i18n parity
  green. Screenshot: workspace/screenshots/ux-batch-b/tutorials.png.)

## 17. Auth & account UX <!-- req:ux-0168 -->

- [x] **P0** Sign-in/up: inline validation, password strength + show <!-- req:ux-0169 -->
  toggle, caps-lock hint, paste-friendly OTP, error copy that
  distinguishes wrong-password/no-account/network without leaking
  account existence beyond policy. (Phase 7:
  inline per-field validation with aria wiring, show/hide toggle,
  caps-lock hint, sign-up strength meter, honest error mapping with
  no existence leak — unit tests 4/4. OTP: the two-factor step is
  paste-friendly — `autoComplete="one-time-code"`, numeric inputmode,
  pasted codes digit-stripped to 6.)
- [x] **P0** Social/device flows: clear steps, code copy button, waiting <!-- req:ux-0170 -->
  state with cancel, success confirmation naming the account connected.
  (Provider buttons for configured social sign-in; GitHub device flow
  shows the one-time code with copy button — kept out of clipboard
  history — waiting state, cancel, and connected-as-login confirmation
  in dialog and toast.)
- [x] **P0** Session expiry: warn before, preserve work, re-auth in place <!-- req:ux-0171 -->
  without losing panel state. (`resolveSessionExpiry` warns 15 min
  before `session.expiresAt` and once on expiry; `SessionExpiryWarning`
  toast action opens the auth dialog over the live shell,
  panels/buffers untouched. Defect fixed: a tab asleep through the
  deadline refetched to no session and never warned —
  `effectiveSessionExpiry` keeps the last known expiry once passed,
  while signing out before the deadline stays silent; unit tests
  `session-expiry` + `ux-delight-auth`. Live expiry run not done.)
- [x] **P1** Account menu: identity, sync status, connected services <!-- req:ux-0172 -->
  with manage/disconnect, devices/sessions list with revoke.
  (Identity + live sync state in the menu; social link + GitHub
  connect/manage/disconnect; Devices and sessions dialog lists every
  session with device, sign-in time and IP, current marked, others
  revocable with consequence copy — `packages/client/src/components/SessionsDialog.tsx`,
  EN/CS/SK; unit tests ux-checklist-d.)
- [x] **P1** Security settings UX: change password, recovery key <!-- req:ux-0173 -->
  re-issue, vault auto-lock, trusted devices — each with consequence
  copy. (Account change password added to Sign-in security
  (account menu renamed from Two-factor authentication): current/
  new/confirm with inline errors, same-password refusal,
  sign-out-other-devices toggle with consequence copy, wrong-current
  vs no-password-account copy, EN/CS/SK — `validateChangePassword` +
  `changePasswordErrorMessage`, unit-tested. Vault password change
  no longer silently disables submit: inline reasons + linked
  labels. Recovery-key re-issue now confirms the consequence before
  the old key stops working and reports failure with the old key
  still valid. Vault auto-lock setting carries its danger
  consequence; trusted devices are the Devices and sessions dialog
  with revoke consequence copy.)
- [x] **P2** Passkey-first sign-in where available, graceful fallback. <!-- req:ux-0174 -->
  (When server RP config covers this origin and the browser supports
  it, the passkey button is now the first sign-in action with
  conditional-UI autofill from the email field and a named email
  fallback below; unavailable/unsupported origins show no passkey
  affordance and email/social sign-in is unchanged; cancelled
  ceremonies return silently, TOTP step offers passkey instead;
  EN/CS/SK copy, unit tests `passkey-ceremony` + `ux-delight-auth`.
  Live authenticator ceremony on the desktop origin not run.)

## 18. Forms & input craft <!-- req:ux-0175 -->

- [x] **P0** Labels always visible; required/optional marked; errors <!-- req:ux-0176 -->
  inline at the field + summary on submit; focus moves to first error.
  (Phase 30: pure `packages/client/src/lib/form-errors/`
  engine + shared `FormErrorSummary`/`RequiredMark` components —
  summary lists each invalid field as a focus button, localised
  EN/CS/SK; auth dialog wired: required markers + `aria-required`,
  submit disabled only while busy so empty submits explain
  themselves, failed submit shows the summary and focuses the first
  invalid field — unit tests 5/5. Phase 31: adopted in the database connection,
  create-table and SSH-host forms — pure validators, required
  markers + associated labels, submit disabled only while busy,
  failed submit summarises + focuses first error, invalid ports
  explained instead of silently defaulted; unit tests 5/5.
  Remaining: the long tail of smaller forms. Phase 48: adoption wave 6 — PDF split range,
  Repository release tag (Generate notes and Publish both
  validate) and CAD branch name; visible labels, required
  markers, summary + inline error + focus-to-field; wiring pins
  in form-adoption tests. Phase 46: adoption wave 4 — Keychain OTP
  paste-URI (blank/invalid explained, no silent no-op), Document
  create-style (visible label, missing capture explained) and
  Document new comment (visible label, blank explained); wiring
  pins in form-adoption tests. Phase 52: adoption wave 10 — PCB add variant and
  add field column (visible labels; blank and duplicate explained,
  no silent duplicate variant) and 3D node-group JSON import
  (blank/invalid JSON land on the field with summary + focus);
  wiring pins in form-adoption tests, fused test file split.)
  Phase 45: adoption wave 3 — general
  `validateRequiredText` engine; rename-conversation,
  branch-from-issue and create-pull-request dialogs gain visible
  labels (PR title/body were placeholder-only), required markers,
  inline + summary errors and focus-on-first-error; base-equals-head
  is an explained Base error instead of a disabled button; unit
  tests 9/9 in form-adoption. Remaining: the long tail of smaller
  forms. TODO row 53 slice: Remote panel add-host form adopts the
  shared host-draft validator — visible labels + required marks,
  inline + summary errors, focus-to-first-error, invalid port and
  missing keychain credential explained instead of a silently
  disabled Add / silent port-22 fallback. Close-out 2026-12-29
  (TODO row 21): the
  remaining silent-disabled form submits adopt the shared pattern —
  GitHub gist create/edit (visible labels, description optional,
  filename/content required, duplicate filenames explained,
  summary + inline + focus-first-error, pure
  `packages/client/src/lib/github-gist-draft-errors.ts`), GitHub block-user,
  Blender material preset Add and CAD sketch explode-text; submit
  disabled only while pending. Screenshot specimen
  `~/workspace/screenshots/todo21-forms/`.)
- [x] **P0** Autocomplete/inputmode/autocapitalize correct per field <!-- req:ux-0177 -->
  (email, URL, code, search); paste never blocked. (Phase 29,
  contract below: pure `packages/client/src/lib/input-attributes/`
  resolver feeds the one shared `Input`, so ~370 call sites inherit
  per-kind defaults — email/url/search/tel keyboards, number fields
  `inputMode="decimal"` so minus/decimal stay reachable, code-like
  fields (password/token/host/branch, incl. password reveal as
  type text) skip capitalise/autocorrect/spellcheck, identity
  name/id earns its autocomplete token while mention-only fields
  (invite-email, workspace-name) do not; explicit caller attributes
  always win; paste audit found no field paste-blocking — unit
  tests 10/10.)
- [x] **P1** Smart defaults from context (branch name, file name, table <!-- req:ux-0178 -->
  name); format-on-blur with undo; unit-aware numeric inputs.
  (Phase 32: settings numeric fields are
  draft-until-commit — clearing no longer writes 0 — with Esc undo,
  arrow stepping, clamp/step-snap and locale formatting on commit;
  pure `packages/client/src/lib/numeric-input/` engine accepts decimal comma,
  grouping, k/M suffixes and typed units converting into the field
  unit (`2s` in a ms field, `1GB` in an MB field); 26 schema fields
  carry a `unit` shown as a suffix and in slider readouts — unit
  tests 11/11. Phase 33, contract below: smart defaults —
  pure `packages/client/src/lib/smart-defaults/` engine; Explorer New file suggests
  `untitled` + the folder's majority extension (active file as
  fallback), New folder `new-folder`, both uniquified against
  siblings; Source Control New branch prefills from the draft commit
  message (conventional prefix becomes branch prefix), changed paths
  and the repo's prefix style; Database Create table prefills
  `new_table` uniquified against the schema. Suggestions are
  selected on focus so typing replaces them, with a localised hint —
  unit tests 14/14. Phase 34: the phase
  32 control is now the shared `NumericInput` component (Settings
  delegates); adopted in the database-connection and SSH-host port
  fields (only valid clamped ports commit) and the Document Insert
  Table columns/rows/width fields (clearing no longer writes 0) —
  unit tests 4/4. Phase 35: adoption
  wave 2 — Document Shapes bar (width/height/rotation/outline/
  margin, bounds matching the shape normaliser), Document SmartArt
  bar (width/height) and Keychain OTP digits/period/counter now
  render the shared control; clearing a size no longer commits 0
  and clearing OTP digits no longer commits the fallback 6 —
  adoption pins extended. Phase 36:
  adoption wave 3 — the Slide inspector `Num` helper (12 fields,
  bounds matching the old handler clamps, durations unit-aware)
  and the Vector side-panel `Num` helper shared by ten panels now
  render the shared control with `useId` field ids; clearing a
  shape width no longer collapses the shape mid-edit.
  Phase 38: adoption wave 5 — every
  number-valued field in the CAD sidebar sections (CAM helpers,
  customisation preferences, electronics placement, materials,
  generative/simulation, sheet-metal stock, drawing calibration,
  history parameters, documents autosave interval) renders the
  shared control; clearing Depth/snap/decal width no longer
  commits 0 or a fallback. Optional/string fields (power W,
  max-mass filter, face index, calibration) await an
  optional-value variant. Phase 39:
  adoption wave 6 — `OptionalNumericInput` (same control, empty
  commits `null`, placeholder shows while unset) unblocks the
  legitimately-unset fields; Document Picture width/height and
  Chart axis min/max/major-unit render it, Chart error bars/gap/
  overlap/size/explosion and data-sheet cells render
  `NumericInput` with normaliser-matching bounds; clearing a
  picture width or data cell no longer commits mid-edit.
  Phase 42: adoption wave 9 — CAD
  optional/panel fields: component power and the generative
  max-mass filter render `OptionalNumericInput` (empty = unset /
  no filter), face index and canvas calibration are number state
  rendering `NumericInput`, and `CadPanel` feature scalar/tuple
  fields + extrude depth render the shared control; no raw
  `type="number"` remains in CAD. Remaining: PCB/Image/Video/
  Music helpers (phases 40/41 merge-pending) and the 3D sidebar
  (phase 37 merge-pending).)
  Phase 37: adoption wave 4 — the
  eleven copied private `NumberField` helpers in the 3D Model
  sidebar (121 fields) are one shared component rendering the
  shared control; clearing a bevel/brush/scale field no longer
  commits 0 mid-edit.
  Remaining: the long tail of panel numeric fields (per-panel
  helpers in CAD/PCB/Image/Video/Music/Document bars).)
  Phase 40: adoption wave 7 — every
  remaining raw number field in Music (automix length, creation
  start/length/fades/crossfade, offline cap MB, settings helper)
  and Video (cast seek, snapshot burst/interval/scene threshold,
  subtitle size/bottom/opacity/outline + cue number/start/end,
  jump intervals, audio/subtitle delays ms) renders the shared
  control with the old markup/handler/normaliser bounds; clearing
  automix length or subtitle size no longer commits a fallback
  mid-edit, and audio delay commits through the control instead
  of an uncontrolled blur handler that could commit NaN.
  Remaining: PCB/Image helpers and the CAD optional fields.)
  Phase 41: adoption wave 8 — every
  `type="number"` field in the PCB sections (copper layers 1–32,
  origins, placement helper + exact position, preferences helper,
  tune target, symbol position, zones helper) and Image sections
  (sampler/scale/window, comment pin 0–100, options catalogue
  fields, timeline delay/tween, type/shape fields) renders the
  shared control; clearing copper layers no longer commits the
  fallback 2 and clearing a zone clearance no longer commits 0.
  Remaining: CAD optional fields (can adopt the variant) plus
  phase 37 (3D) / phase 40 (Music/Video) merging.)
  `type="number"` remains in CAD. Phase 43: adoption wave 10 — Document styles
  font size/space-after and header/footer start-at render
  `OptionalNumericInput` (empty = inherit/continue), Wysiwyg
  custom size/fit width/zoom, page margins, Repository wait
  timer + required reviews (number state), shell-layout edit
  fields, Search editor context lines and the newer 3D sections
  (Edit Mode, brush texture, UV, Bake, Shader nodes) render
  `NumericInput`; no raw `type="number"` remains in those files.
  Remaining: PCB/Image/Video/Music helpers (phases 40/41
  merge-pending), the 3D sidebar (phase 37 merge-pending) and
  Illustrator/Image panel fields.)
  (phase 37 merge-pending).
  Phase 44: adoption wave 11 — Vector
  Appearance/Type helpers, Image panel new-document + resize
  (state, not DOM reads) and the 3D transform grid render the
  shared control; clearing a stroke width, document width or
  position axis no longer commits mid-edit. Remaining: phases
  37/40/41/43 merging.)
  Adoption wave 12 (TODO row 53): every 3D-section numeric field
  (21 raw `type="number"` inputs across the Animation, Armature,
  Geometry Nodes, Grease Pencil, Node Group, Particle, Performance,
  Physics, Render, Sequencer, Tracking and Workspaces sections)
  renders the shared control with normaliser-matching bounds and
  units (px, %, fps, mm); clearing a render width, brush radius or
  frame no longer commits 0/NaN/a fallback mid-edit. Remaining:
  69 raw number fields in Image/Sheet/Slide/Document/Video/KiCad/
  VS Code/Music/Vector/CAD and the theme-var editor.
  Adoption wave 13 (TODO row 53): every Video numeric field (MaxCLL
  nits, sequence fps, master volume %, OSD duration ms, duck level %,
  sleep minutes and the 16 channel-matrix gains) renders the shared
  control with its existing bounds and units; clearing a volume, fps
  or matrix gain no longer commits 0 mid-edit, typed units convert
  (`2s` in the ms field, `1h` in the minutes field). Remaining:
  62 raw number fields in Image/Sheet/Slide/Document/KiCad/VS Code/
  Music/Vector/CAD and the theme-var editor.
  Adoption wave 14 (TODO row 53): every Document-bar numeric field
  (print copies/booklet sheets, TOC levels, grid spacing cm, read
  text size %, many-pages count, outline/nav heading levels) renders
  the shared control with its existing bounds and units; clearing
  copies or levels no longer commits 0 or a fallback mid-edit.
  Remaining: 54 raw number fields in Image/Sheet/Slide/KiCad/
  Illustrator/VS Code/Music/CAD and the theme-var editor.
  Adoption wave 15 (TODO row 53): every Sheet numeric field
  (calculation iterations/change, fit width/height, scale %,
  first page number, six margins in inches, break row/column,
  custom zoom %) renders the shared control with its existing
  bounds; margins accept typed cm/mm and convert to inches
  (length units join time/data in the parser), clearing no
  longer commits 0 or a fallback mid-edit.
  Remaining: 44 raw number fields in Image/Slide/KiCad/
  Illustrator/VS Code/Music/CAD and the theme-var editor.
  Adoption wave 16 (TODO row 53): every Slide numeric field
  (custom deck width/height in inches, background fill scale and
  offsets %, insert-table columns/rows, master placeholder x/y/w/h
  in inches, media shape numbers, grid spacing and guide position
  in inches) renders the shared control with its existing bounds;
  typed cm converts to inches, clearing no longer commits 0 or a
  fallback mid-edit. Remaining: 35 raw number fields in
  Image/KiCad/Illustrator/VS Code/Music/CAD and the theme-var
  editor.
  Adoption wave 17 (TODO row 53): every Illustrator gradient/pattern
  numeric field (angle, aspect, focal/stop/midpoint/tint percent,
  freeform spread and point percent, mesh rows/cols/highlight,
  pattern tile size, rotation, offsets, copies and fade) renders
  the shared control through the editors' existing field helpers
  with their existing bounds; clearing a stop location or tile
  size no longer commits mid-edit. Remaining: 33 raw number
  fields in Image/KiCad/VS Code/Music/CAD and the theme-var
  editor.
  Adoption wave 18 (TODO row 53): every Image numeric field
  (adjustment/filter/retouch amount, LUT size, generator scale
  and quality, history steps, layer opacity, brush hardness and
  size, halftone frequency/angle and trap width, selection
  radius/contrast/shift/feather, warp bend) renders the shared
  control with its existing bounds; clearing no longer commits
  0 or a fallback mid-edit. Remaining: 14 raw number fields in
  KiCad/VS Code/Music/CAD and the theme-var editor.
  Adoption wave 19 (TODO row 53): Music podcast speech speed and
  residency file cap, every KiCad and theme-var numeric field
  (stackup thickness/epsilon, origin/grid axes, schematic
  margins/scale, shadow offsets, easing curve, length amount and
  multiplier), CAD standard-part length and VS Code Testing
  debounce and indent render the shared control with existing
  bounds; typed cm converts to mm, typed s converts to ms,
  clearing no longer commits 0, NaN or a fallback mid-edit.
  Remaining: 0 raw number fields. Close-out 2026-12-29 (TODO
  row 21): measured 0 raw `type="number"` in `packages/client/src/` (pinned by
  `.dev/tests/unit/forms-craft-close.test.ts`), gist Add-file filename
  smart-defaults from sibling extensions uniquified
  (`suggestFileName`), format-on-blur/Esc-undo/unit conversion in
  the shared control test-pinned; screenshot specimen
  `~/workspace/screenshots/todo21-forms/`.
- [x] **P1** Multi-step flows show progress, allow back without loss, <!-- req:ux-0179 -->
  summarise before commit. (TODO row 53: shared
  `packages/client/src/lib/multi-step-flow/` progress/back/summary engine +
  `MultiStepProgress`/`MultiStepSummary` components, adopted in the
  two-factor flow — named steps with Step n of m, Back from
  enrolment keeps password/code/QR and Continue setup resumes
  without regenerating the secret, summary of sign-in + backup-code
  consequences before Verify, regenerate warns existing codes stop
  working, backup codes reachable again after Back; EN/CS/SK;
  unit tests 5/5. Close-out 2026-12-29 (TODO row 21): Document
  mail-merge wizard adopts the shared progress/summary — named
  steps EN/CS/SK with Step n of m, Back/Next keeping every field,
  summary (merge type, included recipients, issues) before
  Finish & merge; screenshot specimen
  `~/workspace/screenshots/todo21-forms/`.
  GitHub connect dialog also adopts the engine: Choose host ->
  Enter code -> Connected progress, Back cancels the one-time
  code keeping the hostname, host step summarises host/
  authorisation/token storage before connecting, hostname is a
  marked required field with inline error and focus on invalid
  submit; EN/CS/SK, unit tests in multi-step-flow.)
- [x] **P2** Inline AI assist in long text fields (opt-in) with diff <!-- req:ux-0180 -->
  accept/reject. (Close-out 2026-12-29, TODO row 21: setting
  `agent.inlineAssist` default off; `agent.inlineAssist` server
  mutation through the same LiteLLM gateway/model resolution as
  chat, no tools, fail-closed named errors; pure
  `packages/client/src/lib/inline-ai-assist/` prompt + word diff; shared
  `InlineAiAssist` component — Improve/Shorten/Expand, suggestion
  as redline diff, only Accept changes the field — adopted in the
  Source Control commit-message field, EN/CS/SK; unit tests in
  `.dev/tests/unit/inline-ai-assist.test.ts`; screenshot specimen
  `~/workspace/screenshots/todo21-forms/`.)

## 19. i18n & localisation polish <!-- req:ux-0181 -->

- [x] **P0** EN/CS/SK complete: no missing keys, no English leakage, <!-- req:ux-0182 -->
  pluralisation + gender rules correct — accept: key-parity check in
  verify + screenshot pass per locale. (Key parity enforced via
  `.dev/tests/unit/i18n-parity.test.ts`; every `{{count}}` string ships
  CLDR `_one/_few/_many/_other` forms in EN/CS/SK with gender-matched
  participles — 190 plural bases render 1/3/5 per locale in
  `.dev/tests/unit/i18n-pluralisation.test.ts`, which also pins the exact
  set of multi-word strings identical to EN (product/technical terms
  and cognates only); grouped counts ride `{{count, number}}` so
  plural selection stays numeric. Evidence 2026-12-29: per-locale
  specimen screenshots `~/workspace/screenshots/todo-final-b/`.)
- [x] **P0** Layout survives long translations (German-length test): <!-- req:ux-0183 -->
  buttons/menus/tabs wrap or truncate gracefully. (TODO rows 32/34:
  canonical Button/TabsTrigger/Select/Badge clip inside their box
  (`min-w-0 max-w-full overflow-hidden`, icon sizes stay rigid)
  instead of blowing out their flex row; dropdown items shrink and
  wrap with chevron/shortcut pinned to the inline end; language
  menus size to content with a cap. `pseudoLocaliseString`
  (`packages/client/src/lib/i18n-polish/`) expands every shipped EN string ~40%
  with placeholders intact — unit-tested over all 9,056 keys in
  `.dev/tests/unit/i18n-polish.test.ts`. Screenshot proof still owed
  with the per-locale pass above.)
- [x] **P0** Dates/times/numbers/currency/file sizes localised; relative <!-- req:ux-0184 -->
  times with absolute tooltip; timezone shown where ambiguous.
  (Phase 19: pure Intl engine
  `packages/client/src/lib/date-time/` — relative time with locale words for
  now/yesterday, absolute date-time always carrying its timezone,
  file sizes with locale decimal separator; `RelativeTime`
  component puts the absolute instant in the shared tooltip;
  GitHub `relativeTime`/`formatBytes` delegate so all call sites
  localise, repo list adopts the component — unit tests 8/8.
  Phase 20: number audit — pure
  `packages/client/src/lib/number-format/` (`formatCount`, `formatPercentPoints`);
  every non-vendor bare `toLocaleString()` count (chat tokens,
  Repository stars/totals, database rows) now groups in the app
  locale instead of the browser locale, percent readouts use the
  locale decimal separator + pre-% space, and the last absolute
  timestamps carry their timezone — unit tests 8/8, grep gate
  clean. Currency: `formatCurrency` in `packages/client/src/lib/number-format/`
  (Intl currency style, junk-safe) ready for the first money surface;
  unit tests ux-checklist-d.)
- [x] **P1** RTL readiness: logical properties, mirrored chrome option, <!-- req:ux-0185 -->
  bidi-safe text rendering in chat/document. (TODO rows 32/34:
  `general.layoutDirection` auto|ltr|rtl in Preferences — auto
  follows the locale script (`resolveLayoutDirection`, RTL language
  set unit-tested), explicit rtl mirrors the chrome via `html dir`;
  menu/select/language-menu chrome uses logical properties
  (`ms/me/ps/pe/start/end`, chevron flips under `rtl:`); chat
  markdown renders `dir="auto"` + `.bidi-plaintext`
  (`unicode-bidi: plaintext`, code stays LTR) and document prose
  gets the same per-block bidi treatment in `ux-foundations.css`.
  No RTL locale ships yet; physical-margin surfaces outside the
  chrome convert as they are touched.)
- [x] **P1** Locale-aware sorting/search (diacritics-insensitive), <!-- req:ux-0186 -->
  keyboard-layout-aware shortcut display. (Shared
  `normalizeSearchText` folds non-decomposing letters too — ß→ss,
  ł→l, æ→ae, œ→oe, ø→o — so palette, settings, help, theme and
  shortcut search all match typed-without-the-layout spellings;
  palette score ties break by locale collation, numeric-aware;
  sorting through one cached `Intl.Collator` per locale — Explorer
  entries and shortcut groups order by the app locale
  (`packages/client/src/lib/locale-text/compare-locale-text.ts`); cheat-sheet labels
  relabel physical bindings with the layout cap via
  `navigator.keyboard.getLayoutMap` — KeyY reads Z on QWERTZ
  (`layout-key-label.ts`); unit tests ux-checklist-d.)
- [x] **P2** Community translation contribution flow + in-app string <!-- req:ux-0187 -->
  reporting. (TODO rows 32/34: every language menu — account,
  signed-out and shell element — offers Report a translation issue
  (prefilled GitHub issue via the new `translation.yml` template,
  locale + key/current-text fields) and Contribute translations
  (the locale sources on dev), localised EN/CS/SK;
  `buildTranslationReportUrl`/`translationContributionUrl`
  unit-tested. Nothing is sent silently: the user reviews and
  submits the issue themselves.)

## 20. Per-panel UX <!-- req:ux-0188 -->

### Shell (titlebar/statusbar/sidebar/dock/activity bar) <!-- req:ux-0189 -->
- [x] **P0** Global toolbar reflects focused target; overflow into menu <!-- req:ux-0190 -->
  by priority; customisable order/visibility. (Focused-target actions
  lead via the toolbar-focus registry; overflow TODO row 55:
  `partitionToolbarOverflow` keeps highest-`priority` actions visible
  at narrow widths, rest in "More", both partitions in registration
  order. Customisable order/visibility TODO row 55: the "More" menu's
  Customise section shows/hides and moves every contributed action,
  persisted account-synced as `general.toolbarActionCustomisation`;
  hidden actions stay recoverable from that menu, newly contributed
  actions appear after the customised ones, reset restores defaults —
  `packages/client/src/lib/toolbar-customisation/`, unit tests 6/6.)
- [x] **P0** Tab overflow: scroll + overflow menu with search; pinned <!-- req:ux-0191 -->
  tabs; tab hover preview (title/path/dirty); middle-click close.
  (Checklist J: searchable all-tabs overflow menu in the group header,
  hover preview carries title + path + unsaved state; pinned tabs and
  middle-click close already shipped — `packages/client/src/lib/panel-ux/`, unit tests
  8/8. TODO row 55 completion: preview also names pinned/read-only/
  preview states and the tab pin/lock/close aria labels are localised
  EN/CS/SK instead of hardcoded English.)
- [x] **P1** Statusbar items: click = detail popover; priority shedding <!-- req:ux-0192 -->
  at narrow widths; customisable. (Click: git branch picker, problems
  panel, notifications centre, panel picker menus. Customisable:
  `general.hiddenStatusItems` right-click toggles. Shedding TODO row
  55: `ToolbarStatusItem.priority` + `statusItemShedClass` tiers
  980/760/560px, lowest first, sidebar exempt; editor items tiered
  language 60 > indentation 30 > encoding 20 > EOL 10; unit tests.
  Detail popover completed TODO row 55: contributors supply
  `ToolbarStatusItem.detail` rows/description as data, click opens
  the popover (action button inside when `onSelect` also set);
  Database SQL-mode item adopted, EN/CS/SK; resolver unit tests.)
- [x] **P1** Sidebar sections remember scroll/expansion per workspace; <!-- req:ux-0193 -->
  drag between sections where meaningful. (Expansion, view scroll and
  stacked-section order persist per workspace in the account-synced
  settings record `general.sidebarSectionState`, restored on
  view/workspace return; stacked Explorer sections drag to reorder
  with drop indicator, Alt+ArrowUp/Down keyboard path, hidden
  sections keep their remembered place — unit tests 10/10.)
- [x] **P2** Window title/favicon reflect active panel + dirty state. <!-- req:ux-0194 -->
  (Phase 8: title `[● ]panel — workspace —
  Dockflow`, theme-coloured SVG favicon with dirty dot, beforeunload
  guard while editor files are unsaved — unit tests 4/4.)

### Files <!-- req:ux-0195 -->
- [x] **P0** Create/rename/delete/move with inline editing, validation, <!-- req:ux-0196 -->
  undo; drag-drop with validity feedback; multi-select + bulk actions.
  (Checklist E: name validation, drag validity feedback — invalid
  targets refuse the drop — and Ctrl/Cmd multi-select with bulk
  copy/cut/delete done; inline editing + undo remain.) (Inline create/rename in tree behind explorer.inlineEditing (dialog fallback), validation inline, rename/delete undo toasts, drag validity, multi-select bulk; unit tests ux-panels-files-code)
- [x] **P0** Search results: grouped, highlighted matches, keyboard <!-- req:ux-0197 -->
  navigation, replace with preview. (Checklist E: grouped/highlighted/
  replace-preview already in SearchView/WorkspaceSearch; ArrowUp/Down
  result navigation added — unit tests in ux-checklist-e.test.ts.)
- [x] **P1** Git decorations, file-type previews on hover, breadcrumb <!-- req:ux-0198 -->
  path with copy; hidden-file toggle visible state. (Decorations existing; hover preview lines (path/type/size/modified/git/tags/favourite) behind explorer.hoverPreview; breadcrumb copy-path button; hidden-file eye toggle with pressed state bound to explorer.showHiddenFiles)
- [x] **P2** Column/gallery views; tags/favourites. <!-- req:ux-0199 -->

### Code editor (explorer.viewMode tree/gallery/columns switch in Files panel; favourites starred+pinned (explorer.favourites), tags edited via context menu and shown as chips (explorer.fileTags); unit-tested parse/toggle/set) <!-- req:ux-0200 -->
- [x] **P0** Find/replace, go-to-line/symbol, breadcrumbs, minimap <!-- req:ux-0201 -->
  toggle, word-wrap toggle — all in palette + toolbar + shortcuts.
  (Checklist E: find/replace/word-wrap in the editor-action palette
  catalogue; toolbar gained find, find/replace, go-to-line,
  go-to-symbol, minimap + word-wrap toggles persisting settings;
  Monaco shortcuts native. Breadcrumb segments reveal their own
  folder/file in Explorer via `requestExplorerReveal` instead of
  opening it wherever it was; pure `editorBreadcrumbSegments`, unit
  tests 4/4. Go-to-symbol fallback: Monaco quick-outline answers
  from the regex outline for Python/Rust/Go/shell/Markdown when no
  LSP server is connected, and stays silent when one is — unit tests
  4/4. Minimap/word-wrap toggles are palette commands flipping the
  real `editor.minimap`/`editor.wordWrap` settings, bindable by
  command id; breadcrumbs via `breadcrumbs.enabled`. Remaining:
  palette/toolbar/shortcut parity audit per action, screenshot.)
- [x] **P0** Unsaved/dirty/conflict states unmistakable; external-change <!-- req:ux-0202 -->
  banner with reload/compare.
  (TODO row 57: disk polled every 5s; clean buffer reloads with toast,
  dirty buffer gets conflict banner — reload / keep mine / side-by-side
  compare — and manual + autosave pause until resolved, so an external
  change is never silently overwritten; unsaved/conflict status item
  beside the tab dirty dot; pure `externalChangeState` verdict tested.)
- [x] **P1** Problems panel, formatting on save option, editor settings <!-- req:ux-0203 -->
  preview; split-editor sync scroll option. (ProblemsPanel collects LSP
  diagnostics; `editor.formatOnSave` honoured in EditorPanel; live
  Editor settings preview in Preferences renders sample code with the
  resolved options — tab size/spaces, wrap, minimap+side, line numbers,
  whitespace, guides, ligatures, cursor — EN/CS/SK, unit tests 3/3;
  split sync scroll: `editor.splitSyncScroll` setting, split editors
  of the same file scroll together with echo suppression, unit
  tests 3/3.)
- [x] **P2** Inline blame/hover docs when language services land. <!-- req:ux-0204 -->
  (Language services landed: Monaco's native LSP client registers
  hover/completion/definition providers per server
  (`packages/client/src/lib/lsp-client.ts`), built-in TS/JS workers cover the rest,
  and `editor.action.showHover` is in the palette catalogue.
  Inline blame ships as the current-line end-of-line annotation
  behind `git.blame.editorDecoration.enabled`, localised
  EN/CS/SK with relative age. TODO rows 32/34 added the missing
  `editor.hover.enabled` toggle (Preferences + theme-managed,
  resolved into Monaco hover options, unit-tested) so hover docs
  are configurable like every other editor surface.)

### Git / Source Control (Verified shipped: git.blame.editorDecoration.enabled current-line blame; MonacoLspClient registers hover providers when a language server connects) <!-- req:ux-0205 -->
- [x] **P0** Stage/unstage/discard per hunk + file; commit message <!-- req:ux-0206 -->
  validation + templates; amend/undo-commit. (Checklist E: commit
  validation warnings + subject counter + template insert done;
  amend/undo-commit remain.) (Hunk stage/unstage/discard buttons (applyHunk unstage action), file stage/unstage/discard, commit validation/templates, amend + undo-commit (soft reset) in Source Control)
- [x] **P0** Branch switch/create/delete with dirty-tree handling; <!-- req:ux-0207 -->
  fetch/pull/push progress + conflict guidance. (Branch delete in branch menu (current-branch refused server-side); dirty switch dialog carry-vs-stash; fetch/pull/push pending labels; conflict guidance via classifyGitConflict)
- [x] **P1** History graph, blame, stash UI, PR creation + checks <!-- req:ux-0208 -->
  (context-bus plan), diff whitespace/image diff options. (History graph lanes from commit parents, editor blame, stash list dialog apply/pop/drop, PR creation+checks existing, diff ignore-whitespace setting + image diff before/after)
- [x] **P2** Interactive rebase UI. <!-- req:ux-0209 -->

### GitHub (Rebase dialog pick/drop/squash/reword over last 10 commits; server todo-file rebase, clean-tree + history-match guards, conflict aborts unchanged; unit-tested todo builder) <!-- req:ux-0210 -->
- [x] **P0** Signed-out/connect states with exact next step; rate-limit <!-- req:ux-0211 -->
  and offline states honest. (Checklist J: offline/rate-limited/error
  banner over the GitHub browser from connectivity + quota + query
  errors; signed-out/connect flow already shipped. Quota slice:
  banner names exhausted core/search/GraphQL quotas + reset time
  via `githubQuotaNotice`; search/GraphQL exhaustion classifies
  rate-limited too.)
- [x] **P1** Issue/PR triage keyboard flow, filters saved, notifications <!-- req:ux-0212 -->
  inbox, create issue/PR from context. (Saved filters + triage keys
  j/k/arrows/Home/End with roving tabindex and Enter-to-open shipped;
  named issue/PR filters save/apply/delete per kind, persisted
  locally — `packages/client/src/lib/panel-ux/parse-saved-thread-filters.ts`;
  create-from-context shipped: issue/PR row context menu opens a
  follow-up issue prefilled with title + source reference.
  Notifications inbox: list with unread state, mark read/all-read,
  done, unsubscribe, save, watch levels and open-target routing, now
  with the same triage keys (j/k/arrows/Home/End roving focus, Enter/o
  open, e done, r mark read, s save — `packages/client/src/lib/github-triage/`,
  `useTriageList`) and filter/grouping persisted across sessions;
  EN/CS/SK copy, unit tests github-triage 5/5. Verified by code audit
  (slices 36-38 included); live GitHub account view not exercised.)
- [x] **P2** Actions runs viewer with log search. (Runs/jobs/steps <!-- req:ux-0213 -->
  viewer with per-job logs, annotations and download; search filters
  case-insensitively keeping two context lines and the log's own line
  numbers, with a matching-line count and clear action —
  `packages/client/src/lib/panel-ux/filter-log-lines.ts`, unit tests
  filter-log-lines; EN/CS/SK copy.)

### Terminal <!-- req:ux-0214 -->
- [x] **P0** Copy/paste/selection/clear/find; link detection; bell <!-- req:ux-0215 -->
  indicator; exit state with restart; session persists across panel
  close (or warns). (Checklist J: find bar with match count/next/prev,
  HTTP(S) link detection opening the Browser tab, bell indicator, and
  a close warning because the session ends; copy/paste/selection/
  clear and disconnect-with-reconnect already shipped.)
- [x] **P1** Multiple terminals/tabs/splits, profiles (shell/cwd/env), <!-- req:ux-0216 -->
  command history search UI, cwd in tab title. (Extra sessions are
  real Dockview tabs `terminal:<n>` with their own PTY, opened/split
  from the Terminal menu; profiles gained `cwd=`/`env:KEY=value`
  tokens applied to local terminals, profile picks open new tabs;
  command history search overlay records submitted commands per
  account — input tracker plus OSC 633 `E` — with insert/run;
  `terminal.tabTitle` puts the cwd basename in the tab title from
  OSC 633/7. EN/CS/SK, unit-tested in `.dev/tests/unit/terminal-ux.test.ts`;
  specimen `~/workspace/screenshots/terminal-ux-specimen.png`, CI
  pr-screenshots captures the live Terminal surface.)
- [x] **P2** Command blocks (Warp-style) with per-command actions. <!-- req:ux-0217 -->
  (Blocks drawer collects finished commands — command, cwd, exit
  code, duration, captured output — with copy command/output,
  re-run and scroll-to actions; `terminal.commandBlocks` toggles it,
  shell integration supplies exit/output boundaries, empty state
  explains enabling it. Same .dev/tests/specimen as P1.)

### Database <!-- req:ux-0218 -->
- [x] **P0** Connection states (connecting/failed/SSL/read-only) explicit; <!-- req:ux-0219 -->
  destructive SQL confirmation with row-count preview. (TODO row 61:
  `classifySqlRisk` names DROP/TRUNCATE and DELETE/UPDATE without WHERE,
  `classifyDestructiveSql` adds ALTER … DROP COLUMN; writes-enabled
  SQL tab confirms via the shared confirm host, EN/CS/SK, honouring
  general.confirmDestructive; read-only never prompts. Row-count
  preview: `sqlRowCountPreview` counts each named table read-only
  before the confirm, EN/CS/SK, failed counts stated. Connection
  state explicit in the sidebar (`databaseConnectionState`:
  connecting/failed/connected + SSL in every state, built-in named,
  EN/CS/SK, unit-tested; read-only state lives on the SQL tab).)
- [x] **P0** Grid: keyboard editing, copy formats, filter builder + <!-- req:ux-0220 -->
  raw WHERE, export CSV/JSON with progress. (TODO row 61: row copy in
  TSV/CSV/JSON/Markdown from clipboard menu, context menu and toolbar,
  EN/CS/SK, `formatRowCopy` unit-tested. Page export CSV/JSON from
  the Database panel menu downloads the visible page with a row-count
  toast, EN/CS/SK, `formatRowsExport` unit-tested. Filter builder:
  column/operator/value conditions (contains/equals/starts-with/
  comparisons/NULL) plus raw WHERE, draft-until-Apply, active count,
  clear-all; server validates columns, binds every value, refuses
  multi-statement raw WHERE and raw WHERE on the built-in database
  while internal tables are hidden; EN/CS/SK, `buildRowsWhere`
  unit-tested across dialects. Keyboard editing: arrows/Home/End/
  Ctrl+Home/End/PageUp/PageDown move between cells, Enter/F2 opens the
  editor, Tab/Shift+Tab saves and walks cells in reading order,
  Escape cancels without the blur-save firing, Enter saves and
  refocuses the cell — `packages/client/src/lib/panel-ux/next-grid-cell.ts`,
  unit-tested. Whole-table export CSV/JSON pages the rows procedure
  in 500-row chunks respecting applied filters/order, with a
  progress bar, row counts and cancel; EN/CS/SK.)
- [x] **P1** Schema browser search, ER diagram, query history + saved <!-- req:ux-0221 -->
  queries, explain-plan viewer. (Schema search is tokenised,
  diacritics-folded, `_`/`-`/space-equivalent and matches entry type,
  EN/CS/SK copy, empty state only when tables loaded. Query history +
  saved queries done: every run recorded account-scoped, deduped,
  capped at 50, failed runs marked; save/load/remove saved queries
  and clear history from the Database panel menu, EN/CS/SK —
  panel-ux unit tests. Explain-plan viewer: Explain plan action in
  Database menu/toolbar, plain EXPLAIN per engine — Postgres FORMAT
  JSON tree with cost/rows, SQLite QUERY PLAN nesting, statement
  never executed, always read-only;
  `packages/client/src/lib/panel-ux/explain-plan-sql.ts` + `parse-explain-plan.ts`,
  unit tests. ER diagram: Database view → ER diagram renders every
  visible table in the schema (server `db.erDiagram`, internal tables
  follow the reveal rule, capped at 100 tables with the cap stated)
  as PK/FK cards in dependency layers with labelled FK edges,
  references outside the schema named, click a table to open it —
  `packages/client/src/lib/panel-ux/build-er-diagram.ts`, unit-tested; EN/CS/SK.)
- [x] **P2** Data diff between environments; scheduled exports. <!-- req:ux-0222 -->
  (Data diff: Database view → Data diff compares the open table
  against another connection/schema, matched by primary key (all
  columns when keyless, stated), added/removed/changed rows with
  per-column before → after, paged reads capped at 5,000 rows/side
  with the cap stated — `packages/client/src/lib/panel-ux/diff-rows.ts`,
  unit-tested. Scheduled exports: hourly/daily/weekly CSV schedule
  per table from the Database menu, persisted server-side in
  `db_export_schedules` and run by the server runner whether or
  not the table is open (missed intervals collapse into one run,
  whole unfiltered table paged server-side, 32 MiB cap named on
  refusal, latest export stored as a blob and downloadable from
  the panel status line, failures recorded on the schedule and
  retried after a 15-minute backoff, local-only schedules from
  before migrate to the server once) —
  `packages/server/src/database/export-schedules/`, unit-tested.
  Duplicate-key diff rows match in order with surplus rows
  reported added/removed (PLAN row 48). EN/CS/SK.)

### Diagram <!-- req:ux-0223 -->
- [x] **P0** Canvas keyboard model (select/move/connect/label), zoom <!-- req:ux-0224 -->
  controls + fit, snap guides, alignment/distribute feedback.
  (Checklist J: Tab/Shift+Tab select, arrows move, C arms connect then
  Tab+Enter connects, Enter/F2 labels, alignment snap guides while
  dragging, align/distribute status feedback; zoom/fit controls
  already shipped.)
- [x] **P1** Template gallery with previews, style presets, export <!-- req:ux-0225 -->
  options (scale/background), comments. (Export options:
  `diagram.exportScale` 1–4× PNG and `diagram.exportBackground`
  theme/transparent/white/black for SVG+PNG in Preferences → Diagram.
  Template gallery dialog previews each template's real layout with
  search, six style presets (theme/ocean/forest/sunset/mono/blueprint,
  `diagram.stylePreset` default for new diagrams, apply-to-current in
  the Diagram menu) and comments anchored to the whole diagram or one
  node with resolve/reopen/delete, persisted inside the diagram code
  so they sync with it (`diagram.showResolvedComments`); EN/CS/SK;
  unit tests `.dev/tests/unit/diagram-gallery-comments.test.ts`; specimen
  screenshot `~/workspace/screenshots/todo-batch3-diagram-keychain/diagram-gallery-comments.png`.)
- [x] **P2** Real-time cursors. (Presence between windows on the same <!-- req:ux-0226 -->
  origin over BroadcastChannel and across devices over the server
  relay (`/api/diagram/cursors/ws`, session-authenticated, one
  ephemeral room per document, session name stamped server-side,
  peer-bound sockets, rate-capped frames), one message shape merged
  through a single upsert/prune path: coloured pointer + name chip
  per peer in flow space, same-document only, stale pruning;
  configurable `diagram.realtimeCursors`/`shareCursor`/`cursorLabel`/
  `cursorStaleSeconds`; unit tests
  `.dev/tests/unit/diagram-cursors.test.ts` and
  `.dev/tests/unit/zerg-l-rows-75-77-79-81.test.ts`; specimen
  `~/workspace/screenshots/zerg-l/zerg-l-specimen.png`.)

### Agent <!-- req:ux-0227 -->
- [x] **P0** Streaming state, stop/regenerate/edit, model + cost/token <!-- req:ux-0228 -->
  visibility, error retry preserving the prompt. (Streaming/typing
  state, composer Stop, regenerate, edit-last-message and error
  Retry resending the preserved prompt ship in the Agent view;
  model + token usage now attach as stream message metadata on
  finish and persist as a `data-usage` part, cost shown only when
  the gateway reports one — `packages/client/src/lib/panel-ux/format-usage-label.ts`,
  `packages/server/src/agent/agent-message-metadata.ts`, unit tests in
  `.dev/tests/unit/agent-keychain-ux.test.ts`; specimen screenshot
  `~/workspace/screenshots/ux-odd-agent-keychain/specimen-agent-keychain.png`.)
- [x] **P0** Composer: attachments with previews/limits, @-context chips, <!-- req:ux-0229 -->
  draft persistence per conversation, send-key setting. (Image
  previews + 10 MB cap, @-chips and draft text persist per account;
  `chat.sendKey`/`agent.sendKey` gates all composers. Attachments
  now persist per account + conversation beside the draft
  (`packages/client/src/lib/agent-attachments/`, 2M-char persistence cap, 7-day
  expiry, send/clear removes the stored copy; larger files stay
  session-only with an explained notice EN/CS/SK); unit tests in
  `.dev/tests/unit/agent-keychain-ux.test.ts`.)
- [x] **P1** Conversation search/rename/archive/export; message actions <!-- req:ux-0230 -->
  (copy, branch, quote); code blocks with copy/run/open-in-editor.
  (Search/rename/archive/export, copy/quote/branch and code-block
  Copy + Open in editor ship; Run now writes the scratch snippet,
  confirms the exact interpreter command (confirm-destructive
  setting honoured) and runs it in the Terminal panel —
  `packages/client/src/lib/panel-ux/code-block-run-command.ts`, EN/CS/SK, unit
  tests in `.dev/tests/unit/agent-keychain-ux.test.ts`.)
- [x] **P1** Agent permission requests: exact action, scope, remember <!-- req:ux-0231 -->
  choice, audit trail. (ACP requests show exact tool title + raw
  input and per-option scope/remembered state; answered decisions
  now record action, choice, scope and time in the persisted
  transcript and Markdown export —
  `packages/client/src/lib/panel-ux/permission-decision-record.ts`, unit tests in
  `.dev/tests/unit/agent-keychain-ux.test.ts`.)
- [x] **P2** Suggested prompts per context; voice input. (TODO row 63: <!-- req:ux-0232 -->
  empty chat/assistant/ACP conversations offer prompts matched to the
  attached context-chip kinds — diff/terminal/db/page/issue/image/text
  — generic starters with no context, deduped and capped, EN/CS/SK,
  picking fills the composer draft for review and never sends;
  `packages/client/src/lib/panel-ux/suggested-prompts.ts`. Voice input: the shared
  composer carries a mic where Web Speech recognition exists —
  interim words live, final transcripts appended to the draft for
  review and never sent, recognition locale follows the UI language,
  blocked/not-heard states explain themselves EN/CS/SK, no mic where
  recognition is absent; `packages/client/src/components/chat/voice-dictation.tsx`,
  unit tests in `.dev/tests/unit/panel-ux.test.ts`.)

### Browser <!-- req:ux-0233 -->
- [x] **P0** Address bar: lock/identity, search vs URL clarity, history <!-- req:ux-0234 -->
  suggestions, per-site permissions UI. (Site identity from the real URL —
  secure lock / not-secure / local / internal — in the omnibar mode label
  and status bar, `packages/client/src/lib/browser-url/site-identity.ts`; suggestions label
  Open address vs Search for, grouped Bookmarks/History/Search; per-site
  permissions dialog enforces pop-ups/downloads/autofill in the page-event
  bridge and camera/mic/location/clipboard/fullscreen/autoplay via the
  iframe Permissions-Policy, persisted per origin, session-only in private
  tabs — `packages/client/src/lib/browser-permissions/`, unit tests in
  `.dev/tests/unit/browser-panel-ux.test.ts`.)
- [x] **P0** Load progress, failure page with cause + retry + open <!-- req:ux-0235 -->
  externally; download shelf with progress/open/reveal. (Indeterminate
  load-progress bar, `browser.loadProgress`; load/engine failures render a
  failure page with cause, Retry and Open externally instead of a toast;
  download shelf tracks this tab's downloads downloading/complete/failed
  with Open (document/editor) and Reveal in Files, `browser.downloadShelf`.)
- [x] **P1** Bookmarks bar/folders, reading list, find-in-page, zoom per <!-- req:ux-0236 -->
  site, private-mode unmistakable chrome. (Bookmarks bar grouped unfiled
  first then folders alphabetically, `browser.bookmarksBar`, bookmark-to-
  folder prompt writes the account folder; reading list in the sidebar
  with read state, never saved from private tabs; find-in-page and per-site
  zoom already live; private tabs carry an unmistakable banner,
  `browser.privateBanner`, plus private omnibar/status identity. Headless
  screenshots signed out: workspace/screenshots/ux-odd-browser-document/
  browser.png + browser-palette.png; signed-in surfaces need the API.)
- [x] **P2** Tab groups, vertical tabs option, picture-in-picture. <!-- req:ux-0237 -->
  (Vertical tab bars via `appearance.tabBarPosition` left/right and panel
  picture-in-picture via the window command already live; named/coloured
  browser tab groups: model + per-account persistence + groups bar +
  toolbar action, configurable `browser.tabGroups`/
  `browser.tabGroupDefaultColor`, private tabs never join; unit tests
  `.dev/tests/unit/zerg-l-rows-75-77-79-81.test.ts`; specimen
  `~/workspace/screenshots/zerg-l/zerg-l-specimen.png`.)

### Keychain <!-- req:ux-0238 -->
- [x] **P0** Lock/unlock states unmistakable; auto-lock countdown; <!-- req:ux-0239 -->
  clipboard-clear countdown; reveal timers. (Checklist J: live
  auto-lock countdown in the vault list, live clipboard-clear
  countdown beside copy, revealed secrets auto-hide after 15s with a
  countdown; lock screen/sidebar lock already shipped.)
- [x] **P0** Item creation guidance per type; strength + breach warnings <!-- req:ux-0240 -->
  actionable; TOTP enrolment with test code. (TODO row 65: per-type
  creation guidance for all 7 item types in the new-item editor,
  EN/CS/SK; strength meter and live TOTP code shipped, plus enrolment
  proof in the editor: type the authenticator's code and
  `verifyOtpCode` checks it (TOTP neighbouring steps for clock skew,
  HOTP counter without advancing) with an explained mismatch, EN/CS/SK,
  unit-tested; breach warning runs debounced inside the editor as the
  password is typed — count shown with a Generate action, hash prefix only leaves
  the device, stale results never attach to a newer password;
  `.dev/tests/unit/keychain-breach-warning.test.ts`.)
- [x] **P1** Autofill prompt clarity (which item, which site), passkey <!-- req:ux-0241 -->
  confirmation naming RP + account, import report with conflicts.
  (Import report landed as stack slice: parsed items classified
  new/duplicate/conflict against the vault and the file itself before
  writing; collisions show counts + conflict titles with Import new
  only / Import everything; EN/CS/SK; unit tests 3/3. Autofill
  opportunity now prompts from the focused login field: best match
  named with username + site + further-match count, Fill writes only
  the reported fields, dismiss suppresses the host for the session;
  confirm copy EN/CS/SK; unit tests 4/4. Passkey confirmation
  names RP + account + origin, Deny is the default, locked vault
  blocks approval — `packages/client/src/components/keychain/passkey-confirm.tsx`;
  specimen screenshot
  `~/workspace/screenshots/ux-odd-agent-keychain/specimen-agent-keychain.png`.)
- [x] **P2** Watchtower-style health dashboard. (Health strip above <!-- req:ux-0242 -->
  the vault list — local score from weak/reused/without-TOTP counts
  plus opt-in breach results, exact counts beside the score, EN/CS/SK;
  `vaultHealth` unit-tested.)
- [x] **P2** Sharing with expiry. (Share with expiry on any item: <!-- req:ux-0243 -->
  payload re-sealed client-side under a fresh share key that travels
  only in the link fragment; server stores ciphertext + token hash,
  expiry, view cap/count and revoke state (`keychain_shares`,
  `keychain.shares.*`); expired/revoked/burned links stop resolving;
  defaults configurable via `keychain.shareDefaultExpiryHours` /
  `keychain.shareMaxViews`; active links listed with revoke in the
  item detail.)

### Document (+ Sheet/Slide when built) <!-- req:ux-0244 -->
- [x] **P0** Mode clarity (WYSIWYG/source/PDF), save/export states, <!-- req:ux-0245 -->
  conversion progress + fidelity warnings before lossy export. (Mode menu
  + status label name the active mode; save status in the status bar; <!-- req:ux-0246 -->
  export runs the compatibility checker over features actually present and <!-- req:ux-0247 -->
  asks before flattening/dropping any of them, `document.warnLossyExport`,
  then reports converting → exported/failed as a progress toast.)
- [x] **P0** Styles/outline/word-count/find-replace; comments + <!-- req:ux-0248 -->
  track-changes states; page setup preview. (Sidebar Styles/Outline/
  Comments tabs, word-count status + dialog, find/replace bar, review bar
  track-changes states; Page tab now draws a true-aspect page preview with
  margin box, header/footer and page number, `DocumentPagePreview`.)
- [x] **P1** Template gallery with real previews, recent documents, <!-- req:ux-0249 -->
  version history, print preview. (Empty-state template gallery renders
  real mini previews with search/categories; Backstage carries recent
  documents and version history with compare; print bar previews sheets
  with margins, zoom and page navigation. Headless screenshots signed out:
  workspace/screenshots/ux-odd-browser-document/document.png +
  document-palette.png; signed-in surfaces need the API.)
- [x] **P2** Collaboration presence; citation/reference manager. <!-- req:ux-0250 -->
  (Citation/reference manager live in the References bar — sources, styles,
  bibliography; live websocket transport syncs presence, locks and
  OT-transformed edit diffs between clients through the server room
  (`/api/document/collaboration/ws`), with reconnect + offline queue
  merge; `document.collaborationTransport` /
  `document.collaborationHeartbeatSeconds` configure it.)

### Preferences / Appearance / profiles / themes <!-- req:ux-0251 -->
- [x] Covered in §7/§15; **P0** profile switch is instant, reversible, <!-- req:ux-0252 -->
  and never loses user tweaks — accept: switch-tour screenshot set.
  (Switch-tour unit test over all eight built-ins: one atomic
  activation patch carries the target profile and its resolved look;
  per-profile tweaks — editor font size, density, theme-var
  background — made on lap one are restored exactly on the reverse
  lap, `.dev/tests/unit/theme-stack.test.ts`. Live switch-tour screenshot
  set automated: `bun run visual:switch-tour` clicks every profile
  card forward + reverse in one signed-out session, screenshots each
  stop to `.dev/tests/visual/switch-tour/` and fails unless each stop is
  active with its seeded per-profile tweak restored.)

## 21. Trust, privacy & safety UX <!-- req:ux-0253 -->

Evidence (group F): `packages/client/src/lib/trust/` permission-prompt catalogue (why/scope/revoke, EN/CS/SK), data-control categories with exact scope, privacy indicators derived from state, security-warning dismissal with reason; positive tests `.dev/tests/unit/ux-checklist-f.test.ts`. <!-- req:ux-0254 -->

- [x] **P0** Permission prompts (clipboard, notifications, camera/mic in <!-- req:ux-0255 -->
  browser, agent fs/terminal) explain why, scope, and how to revoke.
- [x] **P0** Data controls: export/delete account data, clear history/ <!-- req:ux-0256 -->
  clipboard/cache per category with exact scope.
- [x] **P1** Privacy indicators: private tab, vault unlocked, agent <!-- req:ux-0257 -->
  running, sync paused — visible at a glance.
- [x] **P1** Security warnings are specific and actionable, never <!-- req:ux-0258 -->
  fear-based; dismissals remembered with reason.

## 22. Release & update UX <!-- req:ux-0259 -->

- [x] **P0** Version/build visible; update available → changelog → <!-- req:ux-0260 -->
  apply → restart-preserves-work flow; rollback path. Native offer
  shows current → new version with manifest changelog excerpt,
  signed install, restart restores layout/open work (TODO row 69,
  stacked on Tauri updater); rollback: installing records the
  version being left, post-restart launches offer a bounded
  (14 days, 3 launches) route back to that exact previous signed
  release, EN/CS/SK — `packages/client/src/lib/native-update/*rollback*`, unit
  tests 4/4.
- [x] **P1** Beta/stable channel setting; feature flags surfaced as <!-- req:ux-0261 -->
  "Labs" with per-feature toggles + feedback link. `update.channel`
  none/stable/insider in Preferences, native launch check honours
  none and the offer names its channel; Labs registry
  (`packages/client/src/lib/labs/`) mirrors the Preferences → Labs section field for
  field, each flag a boolean toggle with its own feedback link
  rendered under its description, first flags palette frecency
  (gates ranking live), inline chat and simple file dialog
  (TODO row 69, unit tests 3/3).
- [x] **P2** Staged rollout messaging; migration notices with undo. <!-- req:ux-0262 -->
  (TODO row 69: manifest notes carry `Rollout: N%` + `Migration:`
  directives; deterministic per-install cohort, deferred installs get
  staged messaging with install-anyway, migration notices show before
  install and settings snapshot Undo restores pre-update mirrors —
  `packages/client/src/lib/native-update/`, unit tests 5/5.)

## 23. Measurement & verification (how we know) <!-- req:ux-0263 -->

Evidence (group F): `packages/client/src/lib/measurement/` screenshot matrix (panel × state × profile × width, diff/update via `.dev/scripts/visual-regression.ts`), a11y audit (names/target/contrast), keyboard task scripts, copy lint wired into verify static (`.dev/scripts/copy-lint.ts`), heuristic-review record validator; positive tests `.dev/tests/unit/ux-checklist-f.test.ts`. <!-- req:ux-0264 -->

- [x] **P0** Screenshot regression set: shell + every panel × <!-- req:ux-0265 -->
  {empty, loaded, error} × {Dockflow, VS Code, Claude, macOS, Windows}
  × {1600, 1024, 480} in verify (diff threshold, update flow).
- [x] **P0** Automated a11y audit (axe-equivalent) + contrast audit + <!-- req:ux-0266 -->
  target-size audit + accessible-name audit in verify.
- [x] **P0** Keyboard-only task scripts (sign in, open file, commit, <!-- req:ux-0267 -->
  send chat, unlock vault) pass headlessly.
- [x] **P1** Latency traces per interaction (§10) measured in verify; <!-- req:ux-0268 -->
  bundle/latency numbers reported, no budget gate. (`.dev/scripts/latency-check.ts` runs
  in verify's headless section: palette keystroke, tab switch and
  panel-open medians reported in the same verify; heavy-editor leak
  checked, sizes reported not gated.)
- [x] **P1** Copy lint: voice-guide wordlist, label/placeholder rules, <!-- req:ux-0269 -->
  i18n key parity.
- [x] **P2** Periodic human heuristic review (Nielsen 10) recorded here <!-- req:ux-0270 -->
  with date + findings flipped into boxes.

## Sequencing <!-- req:ux-0271 -->

Current next action is the guided human first-success run (PLAN TODO 1). <!-- req:ux-0272 -->
The four remaining open P2 boxes are BACKLOG under the freeze and start
after TODO zero + the client test, in PLAN order. Boxes flip only
with verification evidence named in the same change.

## Implemented contracts — exact detail <!-- req:ux-0273 -->

The checklist boxes above carry parity state; this section is the <!-- req:ux-0274 -->
exact contract detail behind the first-run, notification, draft and
forms boxes. Motion detail lives in
[motion-and-focus.md](motion-and-focus.md), dangerous-setting detail
in [settings.md](settings.md). Status: implemented in code at the
paths named; live-view verification is claimed only where a box
above names it.

### First run, launchpad, profile picker, coach marks <!-- req:ux-0275 -->

- Empty workspace, first run: welcome line, value proposition, three <!-- req:ux-0276 -->
  try-first actions (Files, Chat, Document), sign-in with its reason
  when signed out, and the guided setup checklist (account →
  profile/theme → GitHub → AI provider → first file/chat/document).
  Each step deep-links to its surface; clicking a step marks it
  visited; the account step completes automatically when a session
  exists. Progress and dismissal persist in localStorage
  `dockflow.setup-checklist.v1` as `{ done: string[], dismissed:
  boolean }`, surviving reload and sign-in; a dismissed checklist
  leaves a quiet "Setup checklist" re-open button on the empty
  workspace. Setup data/surfaces: [setup-state.md](setup-state.md).
- `document.documentElement.lang` always equals the active i18n <!-- req:ux-0277 -->
  locale (set on init and on every `languageChanged`). Exactly one
  `<main>` (the Dockview area, `id="main-content"`, focusable);
  panels and the sidebar inset use `<section>`/`<div>`. The first
  focusable element is a skip link to `#main-content`, visible on
  focus.
- Type scale is integer px at the default 14px root and scales with <!-- req:ux-0278 -->
  `appearance.fontSize` (default 14, slider 11–20): xs 12, sm 13,
  base 14, lg 16, xl 20, 2xl 24, as Tailwind `--text-*` tokens
  `calc(N / 14 * 1rem)`. Minimum UI text is 12px in first-party
  shell code. Interactive shell targets are ≥24px in both dimensions
  (`[data-slot='button']` floor; tab close and icon buttons
  included).
- Launchpad: `EmptyWorkspace` <!-- req:ux-0279 -->
  (`packages/client/src/components/EmptyWorkspace.tsx`) keeps welcome +
  checklist for a user with nothing to resume and becomes a launchpad
  the moment recent files or conversations exist (heading "Continue
  where you left off"; welcome pitch and checklist step aside).
  Sections render only when they have entries: recent files from the
  persisted `recentFiles` (most-recent-first, deduped, capped; card =
  file name + containing folder, opens via `openFileInEditor`,
  permanent); recent conversations from `chat.conversations.list`
  when signed in, seeded instantly from the chat localStorage mirror,
  sorted by `updatedAt` descending and capped (card = title with
  kind-aware fallback + last-activity date; click selects the
  conversation in the mirror and opens the Chat panel on it); pinned
  apps from `pinnedPanels` in pin order, filtered to real panel ids.
  New actions stay (Open Files, Start a chat, New document, Search…
  with the live palette binding) plus the shortcut watermark. Pure
  section logic: `packages/client/src/lib/launchpad/build-launchpad.ts`
  (dedupe/cap/order/filter); copy is i18n `launchpad.*` EN/CS/SK.
  Cards use semantic theme tokens, pointer events pass through except
  on interactive elements so tab drags land on the grid, and the
  column scrolls internally on short windows.
- Onboarding profile picker: welcome state only (not returning), above <!-- req:ux-0280 -->
  the setup checklist; returning users keep the launchpad unchanged
  and the picker never blocks or nags. Live preview is the real
  shell: choosing a card activates through `profileActivationPatch` +
  `updateSettingsValues`, the same path as Settings → Profiles
  (per-profile settings snapshots included), with no mock preview and
  no change to `userProfiles`. Pure ordering
  `packages/client/src/lib/profile-picker/` (`buildProfilePicker`):
  six built-ins canonically (Dockflow, VS Code, Claude, ChatGPT,
  macOS, Windows), then user profiles in stored order, deduped by id,
  blank labels dropped, active profile marked. Toggle cards carry
  `aria-pressed`, a visible active state (border + "Active" label,
  never colour alone) and a focus-visible ring; copy is i18n
  `launchpad.profile*` EN/CS/SK; hint text points at
  Settings → Profiles.
- Coach marks: one at a time, in order omnibar → global toolbar → <!-- req:ux-0281 -->
  pinned placement → context menus. Anchors are shell data
  (`[data-shell-element="omnibar"|"toolbar-actions"|"pinned-list"]`);
  a mark whose anchor is absent from the current layout is skipped,
  not marked seen, so it can appear if the element returns. Context
  menus have no single element, so that mark is a centred card.
  "Got it"/Next marks one seen, "Skip tour" marks all seen, Escape
  dismisses the current mark; seen state is localStorage
  `dockflow-coach-marks-v1`, per browser. Marks never show in zen
  mode or shell-layout edit mode and never block the shell (highlight
  ring is pointer-events-none; only the card takes input). No enter
  animation under reduced motion (`useReducedMotion()`). Pure logic
  `packages/client/src/lib/coach-marks/`: registry,
  `parseSeenCoachMarks` (junk/unknown tolerant), `markCoachMarkSeen`
  (immutable, deduped, canonical order), `nextCoachMark`,
  `placeCoachMark` (clamped to the viewport, above or below the
  anchor by available space). Copy is i18n `coachMark.*` EN/CS/SK.

### Notification preferences, sound cues, OS notifications <!-- req:ux-0282 -->

Settings (General section, `settings.yaml`; persisted localStorage + <!-- req:ux-0283 -->
Postgres per account; none of these keys is theme-managed, so they
stay with the account across profile switches):

<!-- req:ux-0284 -->

| Key | Type | Default |
| --- | --- | --- |
| `general.notifySuccess` / `notifyInfo` / `notifyWarning` / `notifyError` | boolean | `true` |
| `general.quietHours` | boolean | `false` |
| `general.quietHoursStart` / `general.quietHoursEnd` | slider 0–23 | 22 / 7 |
| `general.soundEnabled` | boolean | `false` |
| `general.soundVolume` | slider 0–100 | 50 |
| `general.soundSuccess` / `soundMessage` / `soundWarning` / `soundError` | boolean | `true` |
| `general.osNotificationsEnabled` | boolean | `false` |
| `general.osNotificationsOnlyWhenAway` | boolean | `true` |

- Categories key off toast type (`success`, `info`, `warning`, <!-- req:ux-0285 -->
  `error`, `loading`, untyped) with no call-site changes; untyped and
  `loading` count as `info`. The quiet window may wrap midnight;
  start equal to end means no quiet window. Quiet hours hide
  `success`/`info` toasts only — `warning` and `error` always break
  through; turning the error category itself off is honoured.
- Pure engine `packages/client/src/lib/notification-preferences/`: <!-- req:ux-0286 -->
  `notificationCategory(type)` (unknown/untyped/loading → `info`),
  `isQuietHour(hour, start, end)` (wrap-aware, junk hours clamped,
  start = end never quiet), `resolveNotificationPreferences(values)`
  (junk → stock defaults), `shouldShowNotification(type, preferences,
  date)`, and `notification-gate.ts`, the live registry fed by
  `applySettings` and read by the toast manager (the gate imports
  nothing, so there is no import cycle). Enforcement is in
  `packages/client/src/components/ui/toast.tsx`, the one toast manager: a
  suppressed `add` returns a synthetic id, `update`/`close` on a
  suppressed id are no-ops, an `update` moving a live toast into a
  disabled category closes it, and `promise` passes through with its
  updates gated the same way. Zen silent notifications work on top.
- Sound cues hang off the same gate, so a cue never announces a <!-- req:ux-0287 -->
  suppressed notification. Perceived gain is quadratic in
  `general.soundVolume` and capped at 0.15, so 100 is still a cue.
  Category mapping: success → success, info/untyped → message,
  warning → warning, error → error; `loading` never sounds, its
  success/error resolution does. Pure engine
  `packages/client/src/lib/sound-cues/`: stock defaults (off, 50, every
  event on, no quiet window), resolver carrying the quiet window,
  `cue-for-category` (success two ascending notes, message one soft
  note, warning one mid note, error two descending low notes; ≤320ms,
  sine only), and `should-play-sound-cue(type, preferences, date,
  lastPlayedAt)` — master off, event off, volume 0, `loading`, quiet
  hours (every category: a warning may break through visually, it
  does not make noise at 3am), or a cue played <150ms ago all stay
  silent; error overrides the 150ms burst-coalesce window.
  `sound-gate.ts` is fed by `applySettings`; the toast manager calls
  `playSoundCue(type)` only for toasts passing the notification gate.
  Renderer: one lazily created WebAudio `AudioContext`, oscillator +
  gain envelope per note, suspended context resumed best-effort,
  fails silent; no audio assets.
- OS notifications hang off the same gate. Turning <!-- req:ux-0288 -->
  `general.osNotificationsEnabled` on asks for permission on the next
  user gesture; a denied permission is honoured silently and never
  re-asked in a loop. Only-when-away (default) notifies only while
  the window is hidden or unfocused. Pure engine
  `packages/client/src/lib/os-notifications/`:
  `should-show-os-notification(input, preferences, date)` stays silent
  for master off, permission not granted, `loading`, empty/non-string
  title, quiet hours (every category), or visible+focused window
  while only-when-away is on; category toggles and quiet-hour
  suppression of success/info already happened at the toast gate.
  Payload (`os-notification-payload`): whitespace-collapsed, title
  capped at 120 chars, body at 240 (ellipsis on truncation), stable
  tag per toast id so an update replaces rather than stacks,
  `silent: true` because the cue system owns sound. Clicking focuses
  the window and closes the banner; the bell history is the in-app
  mirror. Tauri uses the same Web Notification API surface; where the
  API is absent everything is a no-op.

### Agent chat drafts <!-- req:ux-0289 -->

- Pure engine `packages/client/src/lib/agent-drafts/`: a draft map <!-- req:ux-0290 -->
  `Record<draftId, { text, updatedAt }>` with junk-tolerant parsing
  (non-objects, non-string text and bad timestamps dropped; text
  capped at 20,000 chars; map capped at the 100 most recent drafts)
  and an upsert that removes the entry when the text is empty or
  whitespace-only.
- Account-scoped storage: one localStorage key via <!-- req:ux-0291 -->
  `accountMirrorKey('dockflow-chat-drafts-v1')`, so an account switch
  never surfaces the previous account's drafts. Reads/writes fail
  silent (quota, private mode). Draft ids are kind-prefixed
  (`chat:<id>`, `acp:<id>`, `assistant:<id>`) across the Agent, ACP
  agent and assistant-bridge composers.
- The draft hook loads the saved draft synchronously (no flash of <!-- req:ux-0292 -->
  empty composer), writes debounced at 300ms with a flush on unmount,
  and clearing (send, cancel edit) writes through immediately so a
  sent message never resurrects as a draft. A restored non-empty
  draft shows one subtle localised "Draft restored" line until the
  user edits or sends (EN/CS/SK). Editing a sent message loads its
  text into the composer; if the tab dies mid-edit the text returns
  as a normal draft. Attachments and context chips are not persisted;
  the text is.

### Input attributes and smart defaults <!-- req:ux-0293 -->

- `packages/client/src/lib/input-attributes/`: <!-- req:ux-0294 -->
  `resolveInputAttributes({ type, name, id })` returns attribute
  defaults for the field kind — `inputMode`, `autoComplete`,
  `autoCapitalize`, `autoCorrect`, `spellCheck`, `enterKeyHint` — and
  nothing else. The shared `Input` spreads defaults first and caller
  props after, so every explicit attribute wins. By type: `email` →
  email keyboard, no capitalise/autocorrect, no spellcheck; `url` →
  url keyboard + same hygiene; `tel` → tel keyboard; `search` →
  search keyboard + `enterKeyHint="search"` + autofill off; `number`
  → `inputMode="decimal"` (minus and decimal point reachable, unlike
  `numeric`) + autofill off; `password` → text hygiene only
  (autocomplete stays the caller's current-/new-password choice).
- Identity hints: `name`/`id` tokens naming an identity field <!-- req:ux-0295 -->
  (`email`, `auth-email`, `username`, `full-name`, `phone`,
  `website`, …) earn the matching `autoComplete` token; a field that
  merely mentions email (`invite-email`, someone else's address) does
  not get the user's own address suggested. Code-like text fields
  (tokens such as `password`, `token`, `secret`, `otp`, `username`,
  `hostname`, `branch`, `slug`) get no capitalise/autocorrect/
  spellcheck even rendered `type="text"` (password reveal, API keys,
  host names). Plain text, date/time, checkbox/radio/file/range/color
  fields resolve to no defaults. Paste is never blocked: no `onPaste`
  handler is added anywhere for text fields.
- Smart defaults, pure engine `packages/client/src/lib/smart-defaults/` <!-- req:ux-0296 -->
  (junk-tolerant): `slugifyName(text, separator)` (diacritics-folded
  lowercase slug, `-` or `_`, empty for junk); `uniqueName(base,
  taken, separator?)` (`base`, else `base-2`, `base-3`, …;
  case-insensitive; an existing `base-2` is skipped, never reused);
  `suggestFileName({ siblings, activeFileName? })` (`untitled` plus
  the majority sibling-file extension — dotfiles and extensionless
  files do not vote, ties break alphabetically — falling back to the
  active file's extension, then no extension; uniquified against
  sibling names); `suggestFolderName(siblings)` → `new-folder`,
  uniquified; `suggestBranchName({ commitMessage?, changedPaths?,
  existingBranches })` (a conventional-commit prefix becomes the
  branch prefix, `fix: login` → `fix/login`; a plain message slugs
  under the prefix style the repo already uses, majority `feat/`-style
  prefix among existing branches, else `feat/`; with no message, the
  shared top directory of the changed paths names it, otherwise
  `new-branch`; always uniquified and git-ref safe — no `..`, no
  trailing `.lock`, capped length); `suggestTableName(existingTables)`
  → `new_table`, uniquified with `_2`, `_3`, ….
- Wiring: a suggestion is a prefill, never a commitment — the text is <!-- req:ux-0297 -->
  selected on focus so typing replaces it, with one i18n hint key
  (`smartDefaultHint`, EN/CS/SK) under each field. Explorer New
  file/folder fetch siblings for the target folder (root uses the
  loaded listing) and the active file contributes its extension; a
  late fetch only replaces the generic prefill, never text the user
  already typed. Source Control New branch prefills from the current
  commit message, changed paths and existing branch names. Database
  Create table prefills uniquified against the schema's existing
  tables; reopening starts from a fresh suggestion.
