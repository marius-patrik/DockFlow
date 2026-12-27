# TODO — Dockflow canonical todo list

Patrik's rules (2026-12-27 21:46, final format 21:56): this file is
the single canonical todo list. When Patrik asks for the todo list,
the answer is this file, complete — absolutely everything, no
abbreviated sample. Every slice/agent completion, merge, new request
and decision updates this file in the same change (see
`.agents/AGENTS.md`).

**Format:** sections are numbered 1, 2, 3… and entries are lettered
within their section, giving every entry a stable ID — section number
+ entry letter (1a, 2b…). Emojis go on section headers only, never on
entries. IDs are permanent: moving an entry (e.g. "move 2b above 1a")
changes its position, never its ID; completed/removed IDs are never
reused, and new entries take the next unused letter in their section
(after z: aa, ab…). Order in the file is the priority order. Counts
are measured from the parity/programme checklists; branch work raises
several counts before merge.
Last reorganised: 2026-12-27 21:56 CET.

## 1 🚨 Urgent

- [ ] **1a** Client blank-screen fix — fused imports/JSX on main
      (PinnedApps, ShellLayout, App, i18n) + API crash-loop
      (duplicate exports in `src/server/chat.ts`); verify headless
      root non-empty + health
- [ ] **1b** Push to new public GitHub repo `DockFlow` on Patrik's
      account (secret scan first, CI activates on push)
- [ ] **1c** This TODO list canonicalisation + final numbered/lettered
      format (`agent/todo-final-format`)

## 2 ✨ Active

Features (Patrik direct requests), priority tracks and parity slices
in one section, in priority order.

- [ ] **2a** Remote tab slices 1–5 merged: full in-app Tailscale client
      + SSH hosts — per-account node, login/auth-key, Serve HTTPS,
      peers/ping/exit node/routes/DNS/accounts/lock/health, Taildrop,
      share link + QR. Next: live login/serve verification (Patrik
      auth), macOS/Windows managed install, daemon autostart,
      Settings → Remote deep link
- [ ] **2b** Desktop tiling + floating windows, both first-class
      (`agent/desktop-tiling`) — layouts, snap, keyboard move/resize/
      swap, minimize/maximize/fullscreen, alt-tab, overview,
      workspaces, tile↔float preserving geometry
- [ ] **2c** Zed theme/profile (`agent/zed-profile`) — Zed One Dark/Light
      exact hex as layer data, Zed theme JSON import
- [ ] **2d** Styling next slice (`agent/styling-region-density` built
      merge-pending; rail-overflow-menu + zoom-level also pending)
- [ ] **2e** UX phase 53 (phases 49–51 built merge-pending, 52 merged)
- [ ] **2f** Code-quality next split (github-wiki built merge-pending)
- [ ] **2g** Autonomy next slice (`docs/plans/autonomy.md`;
      secret-scan gate merged, history sweep clean)
- [ ] **2h** Integration verify 5 (`agent/integration-verify-5`)
- [ ] **2i** Merge-backlog lander (land unmerged branches serially)
- [ ] **2j** Strict exact-optional slice 8 (slice 7 built: 347 diagnostics,
      zero TS2375/TS2379, baseline 395 → 347)
- [ ] **2k** Repository 39 — orgs i18n, last deep surface (170/6)
- [ ] **2l** Document §6 Layout (`agent/document-layout`; §5 Design built)
- [ ] **2m** Vector 24 (slice 23 built: 377/337, stroke completion)
- [ ] **2n** 3D 31 built (`agent/blender-parity-slice31` stacked on 30; §13 animation core, merge-pending)
- [ ] **2o** CAD 24 (21 collaboration + 22 import + 23 export built stacked:
      420/298 on stack)
- [ ] **2p** PCB 34 built (`agent/pcb-parity-slice34` stacked on 33: 388/143, design blocks + cleanup)
- [ ] **2q** Music 32 (slice 31 built: 262/226, queue context)
- [ ] **2r** Video 24 (`agent/video-parity-slice24`; 23 built: 242/232)
- [ ] **2s** Image 25 — §40 Print & Prepress (merging)
- [ ] **2t** VS Code next7 (`agent/vscode-next7`; next5/next6 built)
- [ ] **2u** Sheet 5 (slice 4 built: 23/831, rules UI)
- [ ] **2v** Slide 5 (slice 4 built: 31/565, File/backstage)

## 3 📦 Backlog

Parity — 2,153 checked / 5,157 open (merged main, measured), then
programmes.

- [ ] **3a** Sheet 19/835 — largest backlog; Home clipboard/font/alignment,
      File backstage remainder
- [ ] **3b** Slide 23/573 — Clipboard, Font/Paragraph depth
- [ ] **3c** Image 0/602 — compound boxes unchecked by convention, slices
      1–25 landed; §40 prepress, then remaining sections
- [ ] **3d** 3D Model 0/715 — same convention, slices 1–28 landed, 29+30+31 built;
      soft body/cloth/fluid, IK solving, grease pencil §14
- [ ] **3e** Document 162/627 — §6 Layout active, §3 Text/Symbols merging,
      §9 Comments, sections
- [ ] **3f** VS Code 178/475 — long-tail keys, debug/testing/extensions,
      Light Modern + visual suite, Codicons/Seti decision
- [ ] **3g** Vector 372/342 — Type remainder, Transforms/envelopes, Patterns
- [ ] **3h** CAD 381/337 — export landed on stack; native-format decoders
      are licence decisions
- [ ] **3i** Music 259/229 — playback engine depth, library residency,
      mini player, shell-level playback surviving panel close
- [ ] **3j** Video 235/239 — hotkeys, privacy & safety, OpenSubtitles key
- [ ] **3k** PCB 388/143 — graphics/text + page setup, canvas/navigation
- [ ] **3l** Repository 170/6 — orgs i18n active; 5 boxes have no GitHub
      API (PATs, sessions, pin/unpin, social-preview upload, native
      convert-to-discussion)
- [ ] **3m** Styling engine 235/40 (`docs/STYLING-ENGINE.md`)
- [ ] **3n** UX 27/185 boxes (`docs/UX-IMPROVEMENTS.md`; phases through 48
      built, boxes lag phase work)
- [ ] **3o** Code quality: god-file splits remaining — `github.ts`,
      `image-core.ts` (max-file-lines ratchet), `App.tsx` panel
      extraction; one-function-per-file everywhere
- [ ] **3p** Autonomy: Stryker/fast-check/type-aware lint
      (Patrik dependency picks), CI activation on first GitHub push
- [ ] **3q** Strict-plus: exact-optional mass → adopt flag; then
      `noUncheckedIndexedAccess` baseline 13,286

## 4 🔀 Integration / merge-pending

Land serially via `bun scripts/merge-queue.ts <branch>` once main is
clean, stacks tip-first; expect changelog/what's-new union conflicts
(split fused what's-new entries, restore `date:`/`title:`), i18n keys
re-homed into split locale files. API restart when server procedures
change, db:push when schema changes, verify health, hard-reload note.
238 `agent/*` branches total; most are stale already-merged stacks —
verify ancestry, never blind-merge, clean up when safe.

Unmerged at last count (42):

- [ ] **4a** Parity stacks: blender 25/26/27, cad 21/22/23/24, document
      design/layout, music 31/32, pcb 31/32, sheet 4/5, slide 4/5,
      vector 23/24, video 23/24, vscode next5/next6/next7
- [ ] **4b** Features: desktop-tiling, zed-profile
- [ ] **4c** Styling: rail-overflow-menu, zoom-level (+ older styling stack
      branches to verify: chat/spacing/dock-rail/motion/contrast/
      density/sidebar-toast/token-aliases/panel-generic/
      structured-editors/verification/dock-preview/material-backdrop/
      preview-tab/concentric/breadcrumb/tree-rows)
- [ ] **4d** UX phases 44/45/47/48 (+ verify 15–18 landed)
- [ ] **4e** Code-quality splits: github-threads, github-wiki, image-merge,
      keychain-server, music-social, sheet (+ ACP/Slide/Diagram/files/
      keychain-vault/chat/godfiles to verify)
- [ ] **4f** Strict exact-optional 7/8, integration-verify-5
- [ ] **4g** Full verify on a quiet tree (build/bundle/headless/e2e/
      typecheck/docs); ratchets over baseline — biomeIgnore,
      paletteColorClasses, anyAnnotation, tsExpectError, maxFileLines,
      filesOver800/1200Lines, agentsMdLines (tier-3: never raise
      baselines); theme-drift FAILs; contrast/knip baseline shrinks
- [ ] **4h** Delete test accounts; flip UX boxes after screenshot evidence;
      latency re-verify against perf budget

## 5 🙋 Decisions

Waiting on Patrik.

- [ ] **5a** `.env` keys (never chat): Google OAuth client (redirect
      `http://127.0.0.1:5173/api/auth/callback/google`), AI provider
      key, `DOCKFLOW_MCP_TOKEN`, `OPENSUBTITLES_API_KEY` + account;
      Apple sign-in needs paid developer account + verified HTTPS
      domain. After keys: restart API, test sign-in/linking/data pulls
- [ ] **5b** Codicons / Seti file icons bundled dependency (VS Code profile)
- [ ] **5c** CAD solver: custom LM vs planegcs confirmation
- [ ] **5d** Stryker mutation + fast-check installs; type-aware lint
- [ ] **5e** Document align shortcuts Ctrl+L/E/R/J conflict
- [ ] **5f** Image AI model sourcing, proprietary RAW decoder, HEIC/JXL/
      EXR/HDR/PSB + Adobe-binary preset decoders
- [ ] **5g** Vector DWG decoder; licensed colour books (Pantone etc.)
- [ ] **5h** CAD native-format decoders (SAT/Parasolid/Fusion/Inventor/
      SolidWorks/CATIA/NX/Creo/DWG/Rhino/SketchUp), manufacturer
      search provider
- [ ] **5i** Music: MIDI/tracker/TAK, Chromaprint/AcoustID key, scrobble
      keys (Last.fm/ListenBrainz/Jamendo/Genius)
- [ ] **5j** AGPL/GPL licence decisions if commercialising (MuPDF, ffmpeg
      GPL, Essentia, libredwg)
- [ ] **5k** Companion browser extension (deferred by Patrik)
- [ ] **5l** Integration-verify tier-3 gate-script/baseline changes review
- [ ] **5m** Annie connection: how Dockflow connects to the other target,
      whether merge/publish/delete hard gates apply here, timezone
      Bratislava vs Prague, comms style; relationship to Patrik
      Marius still unstated

## 6 🛠️ Infra

- [ ] **6a** ensure-stack reinstalls after VM replacement: CAD kernel venv,
      aria2, yt-dlp (ngspice done)
- [ ] **6b** Backup/restore + production serving (backup previously
      declined; public GitHub push now instructed)
- [ ] **6c** Pre-commit hook inactive (`core.hooksPath=/dev/null` runtime-set;
      enforcement is dispatch/merge-queue/guard — do not retry)
- [ ] **6d** Live client: Mac 127.0.0.1:5173 + tailnet Serve :8443 +
      Space; stack self-recovers (systemd + watchdog); health
      flapping from parallel API restarts is known

## 7 ✅ Done recently (2026-12-27)

- [x] **7a** Repository 37/38 merged — Projects + settings/admin i18n
      (1,772 `repository.*` keys EN/CS/SK)
- [x] **7b** Music 30 merged — library health (259/229)
- [x] **7c** PCB 29+30 merged — hierarchy, annotation + live ERC (354/177)
- [x] **7d** Vector 22 merged — §8 Gradients complete (372/342)
- [x] **7e** Image 24 merged — §39 Error/Empty/Edge States, 23/23 probes
- [x] **7f** Integration verify 1–4 merged — 66 pass/8 fail, coverage 86.2%
- [x] **7g** UX 46 merged — form-error adoption wave 4
- [x] **7h** Styling theme-import merged — Windows `.theme`, Windows
      Terminal, iTerm2 imports as colour profiles
- [x] **7i** Client crash fixes — missing `Search`/`useSetting` imports
- [x] **7j** Full briefing shared with Annie (Patrik approved explicitly)
- [x] **7k** museic v0.1.0 installed on iPhone 15 Pro, pushed to GitHub
