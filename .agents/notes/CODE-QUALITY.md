# Code quality audit + refactor plan

Self-maintaining: update counts/checkboxes as refactors land. Rules are in
`AGENTS.md` (Code quality, binding, Patrik 2026-12-27): DRY, self-explanatory
names, one function per file, file named same as function, no generic
utils/helpers/misc files, clean minimal code.

Baseline 2026-12-27: 149 first-party TS/TSX files, ~55.6k lines
(excluding shadcn ui, Hairline, React Bits vendor). Biome tightened rules
(warn): 48 cognitive-complexity >30, 22 functions >200 lines, 14 files
>800 lines, 40 naming-convention. Warnings don't fail `verify`; errors do.

## Done

- [x] `src/lib/blender/geometry-nodes/part-03.ts` 813 → 760: primitive
  node cases (cube/grid/sphere/cylinder/cone/circle/points) extracted
  verbatim to `evaluate-primitive-node.ts` (null fall-through for
  non-primitives), unit-tested; `filesOver800Lines` baseline 5 → 4.
- [x] `src/lib/utils.ts` deleted — it only wrapped `cn`; all 15 importers now
  import `cn` from the `cn` package, same as shadcn ui components.
  `components.json` utils alias points at `cn`. No generic utils file remains
  (searched `*util* *helper* *misc* *common* *shared*`: zero first-party).
- [x] `src/lib/color.ts` split one-function-per-file into `src/lib/color/`:
  `parse-css-color.ts`, `rgba-to-hex.ts`, `css-color-to-hex.ts`,
  `normalize-css-color.ts`, `clamp-to-byte.ts`, `rgba.ts` (type).
- [x] God-file splits phase 1 (2026-12-27): `src/lib/clipboard.ts` (724),
  `src/lib/keychain-crypto.ts` (550) and `src/server/db-drivers.ts` (1368)
  split one function/class per file into `src/lib/clipboard/`,
  `src/lib/keychain-crypto/` and `src/server/db-drivers/` (shared state in
  named `*-state.ts` modules, types/constants in their own files). Original
  paths remain migration barrels re-exporting the same public API, so
  importers are untouched; behaviour identical (keychain smoke, SQLite
  driver + password-encryption round-trip, clipboard history store checks).
- [x] God-file split: `src/panels/DatabasePanel.tsx` (2597 → 646) —
  sidebar, rows/structure/SQL tabs and row/connection/create-table/confirm
  dialogs extracted to `src/components/database/*`, shared types/constants
  and one-function helpers (`format-value`, `parse-value`, `draft-of`,
  `use-invalidate-db`, `mutation-toast`) alongside; largest piece
  `rows-tab.tsx` (610). Behaviour identical (mechanical extraction).
- [x] Biome: `noExcessiveCognitiveComplexity` (30, warn),
  `noExcessiveLinesPerFunction` (200, warn), `noExcessiveLinesPerFile`
  (800, warn), `useNamingConvention` (warn, non-strict),
  `noUnusedVariables`/`noUnusedImports` (error). Format + lint + typecheck
  already run in `bun run verify`.

- [x] `src/panels/DiagramVisualEditor.tsx` split (2228 → 1170): types/context/prefs
  in `components/diagram/diagram-types.ts`, RF conversion one function per file
  (`marker`, `dash-array`, `to-rf-nodes`, `to-rf-edges`, `from-rf`), node/edge/
  palette/inspector/shape/label components and the visual CSS extracted verbatim;
  `filesOver1200Lines` ratchet 13 → 12. Behaviour identical (mechanical move).
- [x] `src/lib/diagram-model.ts` (1078) split one function per file into
  `src/lib/diagram/` (types, palette, metadata, generate/parse Mermaid,
  layout, fit-groups, templates); original path is a migration barrel.
  Behaviour identical (diagram-model unit tests 12/12).
- [x] `src/server/browser.ts` (931 → 40) split one function per file into
  `src/server/browser/` (upstream fetch + SSRF guard, download filename/
  path helpers, assets, HTTP handler, wisp + WS relay, download-to-
  workspace, tRPC router); original path is a migration barrel.
  Behaviour identical (`scripts/browser-smoke.ts` all ok, incl. wisp
  loopback refusal); `filesOver800Lines` ratchet 43 → 42.

- [x] `src/panels/BrowserPanel.tsx` split (1227 → 655): page-event bridge
  hook, keybindings hook, toolbar-contribution builder, find bar, frame
  content and clear-data/history dialogs extracted to
  `src/components/browser/*`, props/zoom/setting helpers one per file.
  Behaviour identical (mechanical extraction; Biome clean on touched
  files, no typecheck errors in touched files).

- [x] `src/panels/FlowPanel.tsx` split (1137 → 763): diagram type/storage
  (`components/flow/diagram-item.ts`, `diagram-storage.ts`), mermaid loader,
  loading state, export/copy hook and omnibar+toolbar contributions hook
  extracted to `src/components/flow/*`. Behaviour identical (mechanical
  extraction; Biome clean on touched files apart from pre-existing
  complexity/function-length warnings).
- [x] `src/panels/ChatPanel.tsx` split (910 → 364): conversations sidebar,
  omnibar/toolbar/context contributions hook, rename/delete dialogs and
  empty state extracted to `src/components/chat/*`
  (`conversation-sidebar.tsx`, `use-chat-contributions.ts`,
  `conversation-dialogs.tsx`, `chat-empty-state.tsx`). Behaviour identical
  (mechanical extraction; Biome clean on touched files apart from
  pre-existing complexity/function-length warnings; no typecheck errors
  in touched files).

- [x] `src/panels/KeychainPanel.tsx` split (1321 → 830): toolbar/context/
  keybinding/omnibar contributions hook, dialogs and categories sidebar
  extracted to `src/components/keychain/*`
  (`use-keychain-contributions.ts`, `keychain-dialogs.tsx`,
  `keychain-sidebar.tsx`), type labels + category counting one per file
  (`type-labels.ts`, `count-keychain-category.ts`, unit-tested).
  Behaviour identical (mechanical extraction; Biome clean on touched
  files apart from pre-existing complexity/function-length warnings).

- [x] Leaf libs `src/lib/browser-url.ts` (129) and
  `src/lib/keychain-otp.ts` (185) split one function per file into
  `src/lib/browser-url/` and `src/lib/keychain-otp/` (constants/type in
  their own files, private helpers `to-otp-auth` /
  `decode-qr-from-image-data` not re-exported). Original paths remain
  migration barrels re-exporting the same public API. Behaviour
  identical (new unit tests 13/13; browser + keychain smokes pass).
- [x] `src/panels/SettingsPanel.tsx` split (1560 → 996): pinned-panels
  editor, keybindings editor and setting-field control (with its
  code-split colour picker) extracted verbatim to
  `src/components/settings/*` (`PinnedPanelsEditor.tsx`,
  `KeybindingsEditor.tsx`, `SettingFieldControl.tsx`). Behaviour
  identical (mechanical extraction, bodies byte-identical; Biome clean
  on touched files apart from pre-existing panel length/complexity
  warnings). Follow-up: nav, schema form and search/danger dialogs
  extracted to `SettingsNav.tsx` / `SettingsForm.tsx` /
  `SettingsDialogs.tsx` (996 → 807); remaining panel body is state,
  persistence and contributions wiring.
- [x] `src/server/music.ts` split (1151 → 45): procedure groups
  (catalogue/library/playlist/queue/history/statistics/acquisition)
  extracted verbatim to `src/server/music/*-procedures.ts`, shared
  helpers one function per file alongside (`acquire`, `probe-audio`,
  `import-audio-file`, `owned-track-ids`, …), stream handler to
  `handle-music-stream.ts`; `music.ts` only composes the router and
  re-exports the handler, so importers are untouched. Behaviour
  identical (36 core procedures, same names/order; 109 total with the
  flat `music-*.ts` slice modules; music unit tests 52/52, devices
  smoke pass). `filesOver800Lines` drops by one.
- [x] `src/server/slide-pptx.ts` (606) split one function per file into
  `src/server/slide-pptx/` (export/import, transition/timing/effect XML,
  shape/table/chart/notes parsers, xml helpers renamed descriptively:
  `hexColor`, `isSolidColor`, `xmlAttr`); original path is a migration
  barrel. Behaviour identical (`scripts/slide-smoke.ts` round-trip ok).
- [x] `src/components/GlobalContextMenu.tsx` split (1042 → 532): action
  builders extracted to `src/components/context-menu/*`
  (`window-actions`, `clipboard-actions` incl. the clipboard runner,
  `builtin-target-actions`, `custom-actions`, `shell-element-actions`,
  `scoped-action-lists`, `context-submenu`, `menu-state` — the last also
  defines the previously-undefined `MenuState` type). Behaviour
  identical (mechanical extraction; new builder unit tests 4/4 with
  layout/store/settings mocked; Biome clean apart from pre-existing
  naming warnings). `filesOver800Lines` drops by one.

- [x] `src/server/git.ts` (622 → 18) split one function per file into
  `src/server/git/` (remote-host, git instance, git-for-user, run-git,
  branch/ref/path validators, env-diff filter, input schemas) with
  procedure groups in original order (inspection/staging/branch/hunk/
  sync); original path is a migration barrel, importers untouched,
  procedure names/order identical (19). Behaviour identical (new
  validator unit tests 4/4).
- [x] `src/server/database.ts` (519 → 24) split one function per file
  into `src/server/database/` (input schemas, connection row/public
  view/config/ownership, internal-table guard + reveal check,
  SSH-routed config, driver resolution) with procedure groups in
  original order (connections/inspection/rows/schema/query);
  original path is a migration barrel re-exporting `databaseRouter`,
  `INTERNAL_TABLES` and `isInternalTable`, importers untouched,
  procedure names/order identical (21). Behaviour identical
  (mechanical extraction; new helper unit tests 2/2).

- [x] `src/server/tiptap-typst.ts` (1373) split one function per file
  into `src/server/tiptap-typst/` (escaping, inline/block/list/table
  serializers, paragraph formatting, preamble, inline/document
  parsers, paragraph-format unwrap, list builder; the synchronous
  style-catalogue slot is `active-catalogue.ts` with get/set accessors);
  original path is a migration barrel re-exporting the same public API,
  importers untouched. Behaviour identical (mechanical extraction;
  document unit suites 63/63, new barrel tests 4/4).
  `filesOver1200Lines` and `filesOver800Lines` each drop by one.

- [x] Leaf lib `src/lib/keychain-passkey.ts` (422 → 36) split
  one function per file into `src/lib/keychain-passkey/` (passkey
  types, CBOR encoder + authenticator flags constants, client-data/
  sha256/uint32/concat helpers renamed descriptively, COSE key,
  create/assertion/parse, bridge protocol + message guard, injection
  script); original path is a migration barrel re-exporting the same
  public API, importers untouched. Behaviour identical (mechanical
  extraction; new barrel unit tests 5/5, keychain-bridge-smoke ok).
- [x] `src/server/context-bus.ts` (351 → 11) split one function per
  file into `src/server/context-bus/` (input schemas, language
  detection renamed `languageForContextFile`, prepare/owned-
  conversation/append-message helpers renamed descriptively, and
  the prepare/capture/mentions/send procedures in original order
  composed by `context-router.ts`); original path is a migration
  barrel re-exporting the same public API, importers untouched,
  procedure names/order identical (4). Behaviour identical
  (mechanical extraction; new helper unit tests 3/3).

- [x] `src/server/pdf.ts` (372 → 20) split one function per file into
  `src/server/pdf/` (constants, magic check, workspace read, remote
  fetch, input schemas, annotation serialiser renamed
  `annotationToClient`, annotation + file procedure groups composed
  by `pdf-router.ts`, range response, streaming handler); original
  path is a migration barrel re-exporting the same public API,
  importers untouched, procedure names/order identical (6).
  Behaviour identical (mechanical extraction; new helper unit
  tests 6/6).
- [x] `src/server/lsp/router.ts` (451 → 10) split one function per
  file into `src/server/lsp/router/` (input schemas with the shared
  `rangeInput` deduplicated from three copies, checked path, compact
  location/locations/symbols, position tool, code-action fetch, and
  server/diagnostics/navigation/symbol/completion/edit procedure
  groups in original order composed by `lsp-router.ts`); original
  path is a migration barrel re-exporting the same public API,
  importers untouched, procedure names/order identical (18).
  Behaviour identical (mechanical extraction; new helper unit
  tests 5/5).
- [x] `src/server/repos.ts` (288 → 9) split one function per file
  into `src/server/repos/` (connection resolution renamed
  `resolveGithubConnection`, GitHub error mapping renamed
  `runGithubOperation`, repo summary renamed `summariseGithubRepo`,
  cloned-name set, input schema, owner/repo assertion, and
  selection/discovery/clone procedure groups in original order
  composed by `repos-router.ts`); original path is a migration
  barrel re-exporting the same public API, importers untouched,
  procedure names/order identical (6). Behaviour identical
  (mechanical extraction; new helper unit tests 4/4).
- [x] `src/server/sheet-xlsx.ts` (382 → 8) split one function per
  file into `src/server/sheet-xlsx/` (range parse/ref renamed
  `parseCellRange`/`cellRangeRef` — the duplicated merge-range
  parser now reuses `parseCellRange` — ARGB conversion renamed
  `argbToHex`, Excel cell style/conversion renamed
  `excelCellStyle`/`excelCellToSheetCell`, style application
  renamed `applySheetStyleToExcelCell`, and the two workbook
  converters); original path is a migration barrel re-exporting
  the same public API, importers untouched. Behaviour identical
  (mechanical extraction; new helper unit tests 4/4 incl.
  value/formula/merge/style round-trip; sheet smoke all ok).
- [x] `src/server/acp.ts` split (926 → 36): one function per file into
  `src/server/acp/` (presets, constants/types/state, client-app builder
  with fs/terminal handlers, local/remote terminal creation, session
  lifecycle, SSE response, tRPC router); original path is a migration
  barrel. Behaviour identical (mock-agent session start/prompt/
  permission/done/stop verified live; scoped tsc clean; Biome clean
  apart from pre-existing PATH/HOME naming warnings).
- [x] `src/panels/SlidePanel.tsx` split (1118 → 640): omnibar/toolbar
  contributions hook, keyboard-shortcut hook, slide canvas (with footer)
  and thumbnail extracted to `src/components/slide/*`
  (`use-slide-contributions.ts`, `use-slide-keybindings.ts`,
  `SlideCanvas.tsx`, `SlideThumbnail.tsx`), local-deck load/persist one
  function per file (`load-local-slide-deck.ts`, `persist-slide-deck.ts`).
  Behaviour identical (mechanical extraction; Biome clean on touched
  files apart from pre-existing length/complexity warnings; panel bundles
  with real imports).
- [x] `src/panels/DiagramVisualEditor.tsx` contributions extraction
  (1170 → 926): target-aware context actions, toolbar-focus target and
  Edit/View/status contributions moved verbatim to
  `components/diagram/use-diagram-contributions.ts`; `absolutePosition`
  and `isTypingTarget` one function per file (unit-tested); missing
  `NodeData`/`EdgeData`/`EditorContextValue`/`marker`/`dashArray`
  imports restored. Behaviour identical (mechanical extraction).
- [x] `src/server/files.ts` (688 -> 15) split one function per file
  into `src/server/files/` (constants, ignored-name, fs-error mapping,
  language detection, input schemas, ripgrep runner/exclusions/option
  args, workspace search, mutable-path guard) with procedure groups in
  original order (inspection/mutation/search); original path is a
  migration barrel, importers untouched, procedure names/order
  identical (10). Helpers renamed descriptively (`ripgrepExclusions`,
  `ripgrepOptionArgs`, `assertMutablePath`). Behaviour identical
  (mechanical extraction; new helper unit tests 6/6).
- [x] Leaf lib `src/lib/keychain-vault.ts` (426 → 18) split
  one function per file into `src/lib/keychain-vault/` (vault state
  types, `use-vault-store`, `use-keychain-search`, imported-item type +
  `build-imported-item` defaults, Bitwarden item type + parser, CSV
  parser/columns/import, import dispatch, `csv-cell`,
  `to-plaintext-csv`); original path is a migration barrel re-exporting
  the same public API, importers untouched. Behaviour identical
  (mechanical extraction, verbatim-body check; new barrel unit tests
  6/6 covering store epoch/lock zeroing and import/export parsers).


- [x] `src/server/chat.ts` (386) split one function per file into
  `src/server/chat/` (LiteLLM base URL/headers, gateway models fetch,
  chat request handler, conversation kind/serialize/owned/touch,
  first-text/auto-title helpers renamed descriptively, input schemas)
  with conversation/message procedure groups in original order;
  original path is a migration barrel re-exporting the same public
  API, importers untouched, procedure names/order identical (8).
  Behaviour identical (mechanical extraction; new helper unit
  tests 5/5).
- [x] `src/server/keychain.ts` (313 → 9) split one function per
  file into `src/server/keychain/` (input schemas, vault/item
  serialisers, vault lookup renamed `findOwnVault`, HIBP rate
  limit, and vault/item/HIBP procedure groups in original order
  composed by `keychain-router.ts`); original path is a migration
  barrel re-exporting the same public API, importers untouched,
  procedure names/order identical (13). Behaviour identical
  (mechanical extraction; new helper unit tests 4/4).

- [x] `src/server/image-merge.ts` (426 → 16) split one function per
  file into `src/server/image-merge/` (`align-shift`, `hdr-options`
  type, `merge-hdr-layers`, `photomerge-layers`, `focus-stack-layers`,
  `stack-statistics-layers`, `import-raw-image`); original path is a
  migration barrel re-exporting the same public API, importers
  untouched. Behaviour identical (mechanical extraction; new helper
  unit tests 4/4 incl. HDR/collage/focus/statistics PNGs and RAW
  open/refusal through the barrel).

- [x] `src/server/github-threads.ts` (615 → 12) split one function per
  file into `src/server/github-threads/` (input schemas, label/
  milestone/reaction/thread-ref mappers, and label/assignee/
  milestone/comment-reaction/thread-state/pull-request procedure
  groups in original order composed by
  `github-threads-procedures.ts`); original path is a migration
  barrel re-exporting the same public API, importers untouched,
  procedure names/order identical (24). Behaviour identical
  (mechanical extraction; new helper unit tests 3/3; github smoke
  62/62 with the slice-6 wiring check reading the group files).

- [x] Leaf lib `src/lib/browser-engine.ts` (372 -> 25) split one function
  per file into `src/lib/browser-engine/` (config/state/storage keys,
  engine error + factory renamed `makeBrowserEngineError`, SW
  post/probe/wait helpers, config/cookie/ensure/clear, tab/session
  record/forget, Dockview lookup + open-tab, frame URL); original path
  is a migration barrel re-exporting the same public API, importers
  untouched. Behaviour identical (mechanical extraction; new barrel
  unit tests 5/5).

- [x] `src/lib/theme.ts` (2959 → 166): deleted the stale duplicate
  variable catalogue — `theme-registry.ts` is the single catalogue
  (split out for the perf budget), `theme.ts` now holds only the
  types + apply/parse/accent functions every importer actually used.
  Registry deduped (3 identical Shape entries, 3 legacy-alias
  window-control entries; glyph defaults aligned with index.css).
  Theme-drift FAILs 11 → 4 (rest pre-existing); new
  `tests/unit/theme.test.ts` 4/4, alias test now reads the real
  registry. `filesOver1200Lines`/`filesOver800Lines` drop by one.

## Worst offenders (multi-function / oversized)

| File | Lines | Exports | Plan |
| --- | ---: | ---: | --- |
| `src/lib/layout.ts` | 1430 | 54 | Phase 2 started: panel registry extracted to `layout/panel-registry.ts` (407). Next: `open-panel.ts`, `float-group.ts`, `secondary-panel.ts`, … one function per file. |
| `src/panels/DiagramVisualEditor.tsx` | 2089 | 1 | Extract node/edge components, palette, inspector. |
| `src/panels/DatabasePanel.tsx` | 2410 | 1 | Extract grid/toolbar/dialogs into `components/database/*`, hooks into `hooks/*`. |
| `src/panels/DiagramVisualEditor.tsx` | 926 | 1 | Node/edge/palette/inspector + contributions hook extracted to `components/diagram/*` (2026-12-27, was 2228). Next: extract history/clipboard/grouping hooks from the inner component. |
| `src/panels/PdfPanel.tsx` | 1863 | 3 | Merge into Document panel components; extract annotation layer. |
| `src/panels/DocumentPanel.tsx` | 1739 | 2 | Extract modes (wysiwyg/source/pdf) into `components/document/*`. |
| `src/components/AnimatedIcon.tsx` | 272 | 55 | Icon registry exception; consider generated index. |
| `src/i18n/index.ts` | 1467 | 0 | Locale data exception; split per language when touched. |

God-file ratchets (`scripts/ratchets.ts`): `maxFileLines`, `filesOver800Lines`, `filesOver1200Lines` (non-vendor) may only shrink. 31 more files are 400–800 lines; split when next touched, never grow.

## Naming

Vague exported names found: `cn` (package, fine), `t` in
`src/server/procedure.ts` (tRPC convention; rename to `procedureBuilder`
when touched), `getDb` in `src/db/index.ts` (rename `openDatabase`),
`X` icon export in `AnimatedIcon.tsx` (lucide name, fine). Otherwise
exported function names are descriptive. `useNamingConvention` warnings
(40) are mostly constants/props casing — fix opportunistically, then
consider raising to error.

## Refactor order

1. Leaf libs with few importers (`color/`, `browser-url/`,
   `keychain-otp/`, `keychain-passkey/`, `keychain-vault/` done;
   `document-pdf.ts` no longer exists) —
   mechanical, low risk.
2. Server splits (`db-drivers.ts`, `browser.ts`, `music.ts`, `git.ts`,
   `database.ts`, `tiptap-typst.ts`, `context-bus.ts`, `pdf.ts`,
   `lsp/router.ts`, `repos.ts`, `sheet-xlsx.ts` done; next
   `database.ts`, `tiptap-typst.ts`, `files.ts` done; next
   `database.ts`, `tiptap-typst.ts`, `chat.ts` done; next
   `lsp/router.ts`, `repos.ts`, `sheet-xlsx.ts`, `keychain.ts` done; next
   `lsp/router.ts`, `repos.ts`, `sheet-xlsx.ts`, `image-merge.ts` done; next
   `lsp/router.ts`, `repos.ts`, `sheet-xlsx.ts`,
   `github-threads.ts` done; next
   `github.ts`, `image-core.ts` — both touched by unmerged parity/strict
   branches, split once those land) — server-processing rule makes
   these grow.
1. Leaf libs with few importers (`color/` done; next `browser-url.ts`,
   `keychain-otp.ts`, `document-pdf.ts`) — mechanical, low risk.
2. Server splits (`db-drivers.ts`, `browser.ts`, `acp.ts` done; next `github.ts`,
   `image-core.ts`, `music.ts`) — server-processing rule makes these grow.
3. Panel component extraction, one panel per change, verified headlessly
   (Database, Diagram, Browser, Flow, Chat, Keychain, Settings,
   GlobalContextMenu done; Slide + Diagram context/toolbar hooks + ACP
   server split are built on unmerged branches; next untouched: App —
   touched by unmerged styling/UX branches, split once those land).
   (Database, Diagram, Browser, Flow, Chat, Keychain, Slide done; next:
   DiagramVisualEditor context/toolbar hooks).
   (Database, Browser, Flow, Chat, Keychain, Diagram contributions done; Slide split on `agent/code-quality-next`; next: Diagram history/clipboard hooks).
4. `layout.ts` last (most importers, actively changing).
5. Raise Biome warn rules to error per rule as counts reach zero;
   add a verify check that no `utils/helpers/misc` file reappears.
- [x] `src/server/sheet.ts` (298 → 11) split one function per file
  into `src/server/sheet/` (input schema + cap, workbook serialiser
  renamed `workbookToClient`, owned-workbook lookup, xlsx path
  assertion, and the workbook-or-id resolution deduplicated from
  three copies into `resolveWorkbookInput`, with
  workbook/conversion/template/file procedure groups composed in
  original order by `sheet-router.ts`); original path is a
  untouched, procedure names/order identical (17). Behaviour
  identical (mechanical extraction; new helper unit tests 5/5;
  sheet smoke all ok).
| `src/lib/theme.ts` | 778 | 10 | Registry exception for variables; split apply/parse/presets functions out. |
   `keychain-otp/`, `keychain-passkey/` done; `document-pdf.ts` no longer exists) —
   `lsp/router.ts`, `repos.ts`, `sheet-xlsx.ts`, `sheet.ts` done; next
- [x] `src/server/music-social.ts` (776 → 12) split one function per
  file into `src/server/music-social/` (snapshot/share-tracks/privacy/
  blocked-pair/load-share/access/user-names/public-share helpers,
  profile/share/share-interaction procedure groups in original order
  composed by `music-social-procedures.ts`); original path is a
  identical (17). Behaviour identical (mechanical extraction; new
  helper unit tests 3/3, music-social smoke all ok).
   `lsp/router.ts`, `repos.ts`, `sheet-xlsx.ts`, `music-social.ts` done; next
- [x] `src/server/video.ts` (1788 → 29) split one function per file into
  `src/server/video/` (constants/types/session state, ladder, filter
  chain/graph, audio delay, bitmap-subtitle check, command runner
  renamed `runVideoCommand`, frame-rate parser, ffprobe, capabilities
  input, pipeline decision, selected audio, ffmpeg args, segment
  cache, snapshot types/burn filter/filter args/dimensions/frame/
  save/take, frame extraction, storyboard, public session, source
  resolution, session open, router inputs, router, HTTP handler);
  API, importers untouched, procedure names/order identical (157).
  tests 4/4). `filesOver800Lines`/`filesOver1200Lines` each drop
  by one.
- [x] `src/server/github.ts` (2277 → 11) split into `src/server/github/`:
  `github-client.ts`, `run-github.ts`, `github-inputs.ts`,
  `github-mappers.ts`, and procedure groups in original order
  (repo/issue/pull/activity/review/gist/org/discussion/security)
  composed by `github-procedures.ts`; original path is a migration
  barrel, importers untouched, procedure names/order identical (61).
  Behaviour identical (mechanical extraction; new helper unit tests
  4/4; `scripts/github-smoke.ts` 64/64, wiring checks repointed).
   `github.ts` done; next `image-core.ts` — touched by unmerged
   parity/strict branches, split once those land) — server-processing rule makes
- [x] `src/server/github-wiki.ts` (547 → 15) split one function per
  file into `src/server/github-wiki/` (constants/inputs, token
  resolution renamed `resolveWikiToken`, git runner renamed
  `runWikiGit`, per-clone lock, clone sync, page paths/read, context,
  commit-and-push, viewer identity, read/write procedure groups in
  original order composed by `github-wiki-procedures.ts`); original
  tests 4/4).
   `lsp/router.ts`, `repos.ts`, `sheet-xlsx.ts`, `github-wiki.ts` done; next
- [x] `src/App.tsx` split (1046 → 776): layout persistence hook extracted
  verbatim to `src/hooks/use-layout-sync.ts`, edge-area empty hints to
  `src/components/EdgeAreaEmptyHint.tsx` + `SecondaryEmptyHints.tsx`
  (one component per file). Behaviour identical (mechanical extraction,
  bodies byte-identical); `filesOver800Lines` ratchet 5 → 4.
