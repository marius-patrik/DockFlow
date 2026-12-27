# TODO — Dockflow canonical todo list

Patrik's rules (2026-12-27 21:46, format 21:53): this file is the
single canonical todo list. When Patrik asks for the todo list, the
answer is this file, complete — absolutely everything, no abbreviated
sample. Every slice/agent completion, merge, new request and decision
updates this file in the same change (see `.agents/AGENTS.md`).

**Format:** sections are lettered A, B, C… and every item carries a
stable ID — section letter + number (A1, A2, B1…). IDs are permanent:
moving an item (e.g. "move B3 above A2") changes its position, never
its ID; completed/removed IDs are never reused, and new items take
the next unused number in their section. Order in the file is the
priority order. Counts are measured from the parity/programme
checklists; branch work raises several counts before merge.
Last reorganised: 2026-12-27 21:53 CET.

## A — Active: new features (Patrik direct requests)

- [ ] **A1** Remote tab: full in-app Tailscale client managed in Dockflow,
      merged with SSH host management (`agent/remote-tailscale`) —
      per-account node, login/auth-key, Serve HTTPS, peers/ping/exit
      node/routes/DNS, peer → SSH host, share link + QR
- [ ] **A2** Desktop tiling + floating windows, both first-class
      (`agent/desktop-tiling`) — layouts, snap, keyboard move/resize/
      swap, minimize/maximize/fullscreen, alt-tab, overview,
      workspaces, tile↔float preserving geometry
- [ ] **A3** Zed theme/profile (`agent/zed-profile`) — Zed One Dark/Light
      exact hex as layer data, Zed theme JSON import
- [ ] **A4** Client blank-screen fix + push to new public GitHub repo
      `DockFlow` on Patrik's account (secret scan first, CI activates)
- [ ] **A5** This TODO list canonicalisation + lettered/numbered format (`agent/todo-lettered`)

## B — Active: priority tracks

- [ ] **B1** Styling next slice (`agent/styling-rail-overflow-menu` built;
      zoom-level built merge-pending)
- [ ] **B2** UX phase 49 (phase 48 built merge-pending)
- [ ] **B3** Code-quality next split (github-wiki built merge-pending)
- [ ] **B4** Autonomy next slice (`docs/plans/autonomy.md`; secret-scan
      gate built `agent/autonomy-secret-scan`, history sweep clean)
- [ ] **B5** Integration verify 5 (`agent/integration-verify-5`)
- [ ] **B6** Merge-backlog lander (land unmerged branches serially)
- [ ] **B7** Strict exact-optional slice 8 (slice 7 built: 347 diagnostics,
      zero TS2375/TS2379, baseline 395 → 347)

## C — Active: parity slices

- [ ] **C1** Repository 39 — orgs i18n, last deep surface (170/6)
- [ ] **C2** Document §6 Layout (`agent/document-layout`; §5 Design built)
- [ ] **C3** Vector 24 (slice 23 built: 377/337, stroke completion)
- [ ] **C4** 3D 27 (`agent/blender-parity-slice27`; 25+26 built stacked)
- [ ] **C5** CAD 24 (21 collaboration + 22 import + 23 export built stacked:
      420/298 on stack)
- [ ] **C6** PCB 32 (slice 31 built: 361/170, board sync)
- [ ] **C7** Music 32 (slice 31 built: 262/226, queue context)
- [ ] **C8** Video 24 (`agent/video-parity-slice24`; 23 built: 242/232)
- [ ] **C9** Image 25 — §40 Print & Prepress (merging)
- [ ] **C10** VS Code next7 (`agent/vscode-next7`; next5/next6 built)
- [ ] **C11** Sheet 5 (slice 4 built: 23/831, rules UI)
- [ ] **C12** Slide 5 (slice 4 built: 31/565, File/backstage)

## D — Backlog: parity — 2,153 checked / 5,157 open (merged main, measured)

- [ ] **D1** Sheet 19/835 — largest backlog; Home clipboard/font/alignment,
      File backstage remainder
- [ ] **D2** Slide 23/573 — Clipboard, Font/Paragraph depth
- [ ] **D3** Image 0/602 — compound boxes unchecked by convention, slices
      1–25 landed; §40 prepress, then remaining sections
- [ ] **D4** 3D Model 0/715 — same convention, slices 1–26 landed; image
      editor scopes, geometry nodes
- [ ] **D5** Document 162/627 — §6 Layout active, §3 Text/Symbols merging,
      §9 Comments, sections
- [ ] **D6** VS Code 178/475 — long-tail keys, debug/testing/extensions,
      Light Modern + visual suite, Codicons/Seti decision
- [ ] **D7** Vector 372/342 — Type remainder, Transforms/envelopes, Patterns
- [ ] **D8** CAD 381/337 — export landed on stack; native-format decoders
      are licence decisions
- [ ] **D9** Music 259/229 — playback engine depth, library residency,
      mini player, shell-level playback surviving panel close
- [ ] **D10** Video 235/239 — hotkeys, privacy & safety, OpenSubtitles key
- [ ] **D11** PCB 354/177 — graphics/text + page setup, canvas/navigation
- [ ] **D12** Repository 170/6 — orgs i18n active; 5 boxes have no GitHub
      API (PATs, sessions, pin/unpin, social-preview upload, native
      convert-to-discussion)

## E — Backlog: programmes

- [ ] **E1** Styling engine 235/40 (`docs/STYLING-ENGINE.md`)
- [ ] **E2** UX 27/185 boxes (`docs/UX-IMPROVEMENTS.md`; phases through 48
      built, boxes lag phase work)
- [ ] **E3** Code quality: god-file splits remaining — `github.ts`,
      `image-core.ts` (max-file-lines ratchet), `App.tsx` panel
      extraction; one-function-per-file everywhere
- [ ] **E4** Autonomy: Stryker/fast-check/type-aware lint (Patrik
      dependency picks), CI activation on first GitHub push
- [ ] **E5** Strict-plus: exact-optional mass → adopt flag; then
      `noUncheckedIndexedAccess` baseline 13,286

## F — Integration / merge-pending

Land serially via `bun scripts/merge-queue.ts <branch>` once main is
clean, stacks tip-first; expect changelog/what's-new union conflicts
(split fused what's-new entries, restore `date:`/`title:`), i18n keys
re-homed into split locale files. API restart when server procedures
change, db:push when schema changes, verify health, hard-reload note.
238 `agent/*` branches total; most are stale already-merged stacks —
verify ancestry, never blind-merge, clean up when safe.

Unmerged at last count (42):

- [ ] **F1** Parity stacks: blender 25/26/27, cad 21/22/23/24, document
      design/layout, music 31/32, pcb 31/32, sheet 4/5, slide 4/5,
      vector 23/24, video 23/24, vscode next5/next6/next7
- [ ] **F2** Features: remote-tailscale, desktop-tiling, zed-profile
- [ ] **F3** Styling: rail-overflow-menu, zoom-level (+ older styling stack
      branches to verify: chat/spacing/dock-rail/motion/contrast/
      density/sidebar-toast/token-aliases/panel-generic/
      structured-editors/verification/dock-preview/material-backdrop/
      preview-tab/concentric/breadcrumb/tree-rows)
- [ ] **F4** UX phases 44/45/47/48 (+ verify 15–18 landed)
- [ ] **F5** Code-quality splits: github-threads, github-wiki, image-merge,
      keychain-server, music-social, sheet (+ ACP/Slide/Diagram/files/
      keychain-vault/chat/godfiles to verify)
- [ ] **F6** Strict exact-optional 7/8, integration-verify-5
- [ ] **F7** Full verify on a quiet tree (build/bundle/headless/e2e/
      typecheck/docs); ratchets over baseline — biomeIgnore,
      paletteColorClasses, anyAnnotation, tsExpectError, maxFileLines,
      filesOver800/1200Lines, agentsMdLines (tier-3: never raise
      baselines); theme-drift FAILs; contrast/knip baseline shrinks
- [ ] **F8** Delete test accounts; flip UX boxes after screenshot evidence;
      latency re-verify against perf budget

## G — Decisions waiting on Patrik

- [ ] **G1** `.env` keys (never chat): Google OAuth client (redirect
      `http://127.0.0.1:5173/api/auth/callback/google`), AI provider
      key, `DOCKFLOW_MCP_TOKEN`, `OPENSUBTITLES_API_KEY` + account;
      Apple sign-in needs paid developer account + verified HTTPS
      domain. After keys: restart API, test sign-in/linking/data pulls
- [ ] **G2** Codicons / Seti file icons bundled dependency (VS Code profile)
- [ ] **G3** CAD solver: custom LM vs planegcs confirmation
- [ ] **G4** Stryker mutation + fast-check installs; type-aware lint
- [ ] **G5** Document align shortcuts Ctrl+L/E/R/J conflict
- [ ] **G6** Image AI model sourcing, proprietary RAW decoder, HEIC/JXL/
      EXR/HDR/PSB + Adobe-binary preset decoders
- [ ] **G7** Vector DWG decoder; licensed colour books (Pantone etc.)
- [ ] **G8** CAD native-format decoders (SAT/Parasolid/Fusion/Inventor/
      SolidWorks/CATIA/NX/Creo/DWG/Rhino/SketchUp), manufacturer
      search provider
- [ ] **G9** Music: MIDI/tracker/TAK, Chromaprint/AcoustID key, scrobble
      keys (Last.fm/ListenBrainz/Jamendo/Genius)
- [ ] **G10** AGPL/GPL licence decisions if commercialising (MuPDF, ffmpeg
      GPL, Essentia, libredwg)
- [ ] **G11** Companion browser extension (deferred by Patrik)
- [ ] **G12** Integration-verify tier-3 gate-script/baseline changes review
- [ ] **G13** Annie connection: how Dockflow connects to the other target,
      whether merge/publish/delete hard gates apply here, timezone
      Bratislava vs Prague, comms style; relationship to Patrik
      Marius still unstated

## H — Infra

- [ ] **H1** ensure-stack reinstalls after VM replacement: CAD kernel venv,
      aria2, yt-dlp (ngspice done)
- [ ] **H2** Backup/restore + production serving (backup previously
      declined; public GitHub push now instructed)
- [ ] **H3** Pre-commit hook inactive (`core.hooksPath=/dev/null` runtime-set;
      enforcement is dispatch/merge-queue/guard — do not retry)
- [ ] **H4** Live client: Mac 127.0.0.1:5173 + tailnet Serve :8443 +
      Space; stack self-recovers (systemd + watchdog); health
      flapping from parallel API restarts is known

## I — Done recently (2026-12-27)

- [x] **I1** Repository 37/38 merged — Projects + settings/admin i18n
      (1,772 `repository.*` keys EN/CS/SK)
- [x] **I2** Music 30 merged — library health (259/229)
- [x] **I3** PCB 29+30 merged — hierarchy, annotation + live ERC (354/177)
- [x] **I4** Vector 22 merged — §8 Gradients complete (372/342)
- [x] **I5** Image 24 merged — §39 Error/Empty/Edge States, 23/23 probes
- [x] **I6** Integration verify 1–4 merged — 66 pass/8 fail, coverage 86.2%
- [x] **I7** UX 46 merged — form-error adoption wave 4
- [x] **I8** Styling theme-import merged — Windows `.theme`, Windows
      Terminal, iTerm2 imports as colour profiles
- [x] **I9** Client crash fixes — missing `Search`/`useSetting` imports
- [x] **I10** Full briefing shared with Annie (Patrik approved explicitly)
- [x] **I11** museic v0.1.0 installed on iPhone 15 Pro, pushed to GitHub
