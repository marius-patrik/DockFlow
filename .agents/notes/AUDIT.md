# Dockflow audit — what's off

- When: 2026-12-27 ~14:26–14:40 CET. Report only; no fixes applied.
- Method: `bun run verify`, headless browser audit (1600×1000, test accounts
  only, all 12 panels screenshotted + measured), code audit vs `AGENTS.md`.
- Raw evidence: `.agents/notes/audit-browser-raw.md`, `.agents/notes/audit-code-raw.md`,
  screenshots `~/workspace/tools/pwtest/audit/*.png` (47 files).
- Caveat: tree was edited live during the audit (parallel agents); mid-run
  HMR churn black-screened the shell once and the dev build was briefly
  broken ~14:33 CET. Findings marked [churn?] need re-verification on a
  quiet tree. Load times are dev-mode upper bounds.

## Verify

`bun run verify`: **19 pass, 0 fail, 0 warn, 0 skip** (docs, 22 ADRs,
freshness, parity 0/854 sheet, 0/596 slide, 0/789 document, format, lint,
typecheck 23.4s, build 19.7s, 4 smoke tests, headless screenshot + DOM).

## Counts

| Severity | Count |
|---|---:|
| Broken | 9 |
| Security | 6 |
| Ugly / UX | 14 |
| Slow | 5 |
| Missing / dead | 8 groups |
| Rule violations | 5 groups |

## Broken

1. **Browser tab cannot load example.com** [reproduced]: scramjet 502,
   "Cannot read properties of undefined (reading 'history')" error page +
   duplicate toast. SW registers/activates fine (`/scramjet/` scope).
   Run 1 stuck on skeleton with no toolbar, 6 retries/40s.
   Evidence: `audit/browser-example.png`.
2. **Ctrl+K palette + terminal focus**: palette opens but typed query goes
   into the shell (prompt received `DocumentSettings`); Enter would execute
   it. Evidence: `audit/palette-document.png`.
3. ~~**Secondary panel gap = 0px**~~ **Not a bug (2026-12-27 re-measure):**
   group boxes touch by design (padding-inside model); card borders are
   exactly 4px apart (main content bottom 723 → secondary header 727).
4. ~~**Card gap is 2px, token says 4px**~~ **Not a bug:** measured to the
   card border, gaps are 4px T/B/L/R and main↔secondary (headless,
   1600×1000). The 2px was the half-gap group padding.
5. **Context-menu shortcut clipped** — **fixed 2026-12-27:** shortcut span
   wrapped (no nowrap/shrink-0); menus were fixed-width and submenu
   max-height overrode `--available-height`. Now nowrap shortcuts,
   `w-max` menus bounded by available size, submenu height
   `min(70vh, available-height)`. Verified: Ctrl+Shift+V unclipped,
   bottom-edge menu flips up inside viewport.
6. **Floating window initial position overlaps titlebar** — **fixed
   2026-12-27:** `group.api.boundingBox` is relative to the Dockview
   root, `floatGeometry` treated it as viewport coords. Root offset
   added; spawn now y59 (titlebar bottom 33). Floating Browser
   tab-less main [churn?] not reproduced.
7. **Terminal job control** — **fixed 2026-12-27 (needs API restart):**
   `Bun.Terminal` doesn't setsid/TIOCSCTTY; spawn via `setsid -c` on
   Linux. Verified standalone: no warning, Ctrl+Z stops, fg resumes.
8. ~~**Database panel**: fresh account enumerates all app tables incl.
   `user`, `session`, `keychain_vaults`~~ — fixed 2026-12-27: internal
   tables hidden + direct access blocked unless the
   `database.showInternalTables` setting is enabled (server-enforced).
9. Shell black-screen + broken dev build observed mid-audit [churn?] —
   `SecondaryEmptyHint`/`isSecondary` ReferenceErrors; syntax errors in
   WorkspaceSearch/GitHubBrowser/ChatPanel. Re-verify on quiet tree.

## Security (code audit)

> **Fixed 2026-12-27** (all 6 + Broken #8): shared workspace-path guard
> checks symlink-resolved targets; git diff/status filter env files;
> PTY env allowlist; shared upstream-url SSRF policy with DNS checks and
> per-hop redirect validation (PDF + browser); wisp global options fixed
> strict, never mutated per connection; internal tables hidden/blocked
> unless `database.showInternalTables` is on; audit test accounts
> deleted (password redacted from audit-browser-raw.md). Regression
> checks: `scripts/security-smoke.ts` (all passing). Residual: DNS
> rebinding TOCTOU (fetch re-resolves; IP pinning not exposed by Bun
> fetch behind the egress proxy). Server restart required to go live.

1. **Symlink `.env` bypass**: file APIs check requested basename only;
   `assertRealPathInside` (`src/server/files.ts:84`) never re-checks the
   resolved target — `notes.txt -> .env` passes files/document/pdf/ACP.
2. `git.diff` with no path returns whole diff unfiltered
   (`src/server/git.ts:143`) — includes `.env` changes.
3. Terminal PTY inherits full `process.env` (`src/server/index.ts:190`)
   — secrets visible to any signed-in terminal.
4. **PDF proxy SSRF**: hostname-string check only, no DNS check,
   `redirect:'follow'` without per-hop re-validation → redirect to
   loopback/metadata (`src/server/pdf.ts:124,155`).
5. Browser SSRF guard: IPv6 gaps, DNS TOCTOU, global mutable wisp
   `allow_private_ips` race (`src/server/browser.ts:77,107,495`).
6. Public tRPC procedures: only 3 (`health`, `me`, `authProviders`,
   `src/server/trpc.ts:29,34,35`) — good. Test accounts from this audit
   (`audit-test@example.com`, `audit-test2@example.com`) exist in DB;
   delete or keep as fixtures deliberately.

## Ugly / UX

1. ~~Document not pinned~~ **Fixed 2026-12-27:** Document in pinned defaults + one-time migration for exact-old-default lists; signed-in sidebar keeps Settings/Language/Edit rows (collapsed icons too); palette ranks panels/commands above files, exact title first. Was: Document not pinned; post-auth sidebar loses Settings/Language/Edit
   (account chip only) — discoverability. Palette search for "Settings"
   surfaces files before "Open Settings".
2. ~~Code panel~~ **Fixed 2026-12-27:** Untitled empty state (Open file/Start typing/recents), gutter-only line highlight (band was current-line highlight), Untitled in chip/statusbar. Was: Code panel: blank Monaco, no empty state/filename, unexplained band
   under tab bar.
3. ~~Diagram~~ **Fixed 2026-12-27:** minimap hidden at 0 nodes, palette text labels, right panel = diagram properties; attribution kept (Pro-only to hide) at 10px/0.6 opacity. Was: Diagram: blank grey minimap block on empty canvas; unlabeled palette
   icons; right panel mostly empty; "React Flow" attribution visible.
4. ~~Chat~~ **Fixed 2026-12-27:** single unavailable instance. Was: Chat: "Percy is unavailable for this account" ×3 on one screen.
5. ~~Settings~~ **Fixed 2026-12-27:** max-w-5xl two-column grid, raw keys in label tooltip only (search still matches), min-h-0 + bottom padding so last row unclipped. Was: Settings: content max-w-2xl leaves large empty right void; raw setting
   keys under descriptions; bottom row clipped mid-text (scroll).
6. ~~Git~~ **Fixed 2026-12-27:** filename-first rows (directory truncates first, full path tooltip), untracked group action 'Add all', scroll bottom padding. Was: Git: long paths truncated mid-name; "Stage all" offered for UNTRACKED;
   bottom row clipped mid-row.
7. ~~Files~~ **Fixed 2026-12-27:** sidebar section shows placeholder when matching tab active (no duplicate tree); `.venv*` ignored in tree/search. Was: Files: sidebar duplicates file tree below pinned (two trees on screen);
   `.venv-litellm` shown at workspace root.
8. ~~Collapsed sidebar~~ **Fixed 2026-12-27:** section view icon in rail (click expands); Settings/Language/Edit icons post-auth. Was: Collapsed sidebar: lower Files section vanishes (no section icon);
   no Settings icon collapsed or expanded post-auth.
9. ~~Duplicate DOM~~ **Fixed 2026-12-27:** KbdGroup was kbd-in-kbd (now div); new-tab address input removed (focuses omnibar). Was: Duplicate DOM: two `Ctrl+K` kbd at same rect; two identical browser
   address inputs (new tab + omnibar).
10. Layout persistence restored only Diagram tab after re-login [churn?].
11. Ctrl+K from Diagram produced no palette [churn?/scoped-by-design?].
12. Document start: large empty margins (clean otherwise).
13. Keychain/GitHub empty states clean. Tab pills perfect: 6/6/6/6px gaps
    all 11 tabs; titlebar/statusbar centering ΔY=0; collapsed sidebar
    icons Δ=0, labels hidden. (What's right, for the record.)

## Slow (dev-mode click→content)

Keychain 5112ms, Diagram 1706–5972ms (skeleton still at ~4.9s run 2),
Settings palette flow 9002ms, Database 2947ms, Browser 2389ms, Chat
1993ms, Git 1554ms, Terminal 1389ms, Code 1177ms, GitHub 378ms, Files
278ms. Zero console/page errors in clean panel phases.

## Missing / dead

1. ~~32 never-imported files~~ FIXED 2026-12-27: 30 unused shadcn/ui
   primitives deleted (33 remain, all imported; re-add via shadcn CLI if
   needed), `use-highlighted-code` + `highlighter` deleted, deps
   embla/input-otp/recharts/shiki/react-day-picker removed. Knip now gates
   this in `bun run verify` (`knip.json` + `knip-baseline.json`).
2. ~~54 truly dead exports~~ FIXED 2026-12-27: removed (except Omnibar/
   layout/theme variants in parallel-edited files; 62 intentional exports
   baselined in knip, mostly ui primitives). Internal-only exports remain
   (knip `ignoreExportsUsedInFile`).
3. ~~Standalone `PdfPanel`/`PdfFilePanel`~~ FIXED 2026-12-27: shells +
   empty state deleted, `PdfViewer` kept for DocumentPanel. Dead shell
   variants in LanguageMenu/SettingsButton deleted; Omnibar variants
   pending parallel edits.
4. ~~`chat.gatewayUrl` unwired~~ FIXED 2026-12-27: setting removed
   (server env `LITELLM_BASE_URL` is the source of truth).
5. TODO/FIXME in src: **0** (1 stub: extension detection,
   `src/lib/browser-bridge.ts:201`; 95 `biome-ignore`).
6. Parity document.md: **32 flip-candidates verified 2026-12-27** —
   13 full, 19 partial, 0 missing; **12 boxes flipped** (Save-in-place
   headless readback unconfirmed, left unchecked). Small gaps landed
   same pass: autosave interval, margin/paper presets, template
   gallery search/categories/previews, word-count dialog, highlight
   palette, double strikethrough, table grid picker, WYSIWYG zoom.
7. All 12 registered panels reachable. Sheet/Slide apps not started
   (stack choice pending Patrik). Companion extension deferred.
8. Chat needs provider key in `.env`; Google/Apple login unconfigured.

## Rule violations (AGENTS.md)

1. **Server-processing**: 20 client-processing items; biggest pdf-lib
   manipulation (`src/lib/document-pdf.ts:13`), pdf.js search/extract
   (`src/lib/pdf-engine.ts:139,279`), Tiptap↔Typst conversion
   (`src/lib/document-typst.ts:4`), mermaid render + diagram parse/layout
   (`src/panels/FlowPanel.tsx:490`, `src/lib/diagram-model.ts:461`).
2. 10 in-panel secondary bars (Document mode, PDF viewer/search, WYSIWYG
   formatting/link/find, Typst preview, Browser nav/find/view-source;
   6 permanent).
3. 4 native `title=` tooltips. Native colour inputs: 0. Good.
4. Static lucide with animated equivalent: 9 imports / 7 files (+24 ui/).
5. Pill tabs compliant; 2 transparent-mix hovers in filled style
   (`src/index.css:1860,2981`). 29 CSS rules combine ≥2 of
   margin/padding/gap (2 all-three, both zero-resets).

## Suggested fix order

1. Security 1–4 (symlink `.env`, git diff filter, PTY env allowlist,
   PDF SSRF) + Database table exposure.
2. Browser tab load failure (502/history) — headline feature broken.
3. Ctrl+K/terminal focus trap.
4. Spacing leftovers: secondary gap 0px, card gap 2 vs token 4,
   context-menu clipping.
5. Perf: Keychain/Diagram/Settings load.
6. Discoverability: pin Document, Settings entry post-auth, palette rank.
7. Server-processing migration (pdf/diagram/typst conversion).
8. Dead code sweep + flip verified parity boxes (32 candidates).
9. Re-run this audit on a quiet tree; delete audit test accounts.
