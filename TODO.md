# TODO — Dockflow canonical todo list

Patrik's rules (2026-12-27 21:46; format updated 22:01): this file is
the single canonical todo list. When Patrik asks for the todo list,
the answer is this file, complete — absolutely everything, no
abbreviated sample. Every slice/agent completion, merge, new request
and decision updates this file in the same change (see
`.agents/AGENTS.md`).

**Format:** sections are unnumbered, in this order — Urgent,
Priority, Active, Backlog, Integration, Decisions, Infra, Done —
with emojis on section headers only, never on entries. Entries are
numbered with a stable, globally unique number (e.g. "move 14 above
3"): moving an entry changes its position, never its number;
completed/removed numbers are never reused, and new entries take the
next unused number. Order in the file is the priority order. Counts
are measured from the parity/programme checklists on merged main;
branch work raises several counts before merge (noted per entry).
Last reorganised: 2026-12-27 22:01 CET.

## 🚨 Urgent

- [ ] **1** Client blank-screen fix — fused imports/JSX on main
      (PinnedApps, ShellLayout, App, i18n) + API crash-loop
      (duplicate exports in `src/server/chat.ts`); root cause in i18n
      fixed and health verified green 21:58, verify headless root
      non-empty after the current merge settles, hard-reload
- [ ] **2** Push to new public GitHub repo `DockFlow` on Patrik's
      account (secret scan first, CI activates on push) — running
- [ ] **3** This TODO list canonicalisation + format
      (`agent/todo-format-priority`)

## 🎯 Priority

Priority tracks, ahead of Active.

- [ ] **4** Styling next slice (minimize/genie merged 21:57,
      238/37; rail-overflow-menu + region-density built
      merge-pending)
- [ ] **5** UX phase 53 (52 merged; 47–51 built merge-pending)
- [ ] **6** Code-quality next split (github + video splits built
      merge-pending; browser-engine split merged)
- [ ] **7** Autonomy next slice (visual regression, import
      boundaries, nested AGENTS.md, secret scan merged;
      hotspot-rank + flaky-quarantine + worktree-audit built
      merge-pending; `docs/plans/autonomy.md`)
- [ ] **8** Integration verify 6 merged; slice 5 branch also unmerged
      boundaries, nested per-area AGENTS.md, secret scan merged;
      hotspot-rank + flaky-quarantine built merge-pending;
      `docs/plans/autonomy.md`)
      boundaries, nested AGENTS.md, secret scan merged; hotspot
      rank + flaky quarantine + evidence bundle built
      merge-pending; remaining Stryker/fast-check/type-aware lint
      are Patrik dependency picks; `docs/plans/autonomy.md`)
      merge-pending; failure-recovery built
      (`agent/autonomy-failure-recovery`); `docs/plans/autonomy.md`)
      boundaries, nested AGENTS.md, secret scan, worktree-audit
      merged; hotspot-rank + flaky-quarantine + evidence-bundle +
      autonomy-metrics built merge-pending; `docs/plans/autonomy.md`)
      boundaries, nested AGENTS.md, secret scan, worktree-audit
      merged; hotspot-rank + flaky-quarantine + evidence-bundle +
      metrics + merge-forecast built merge-pending;
      `docs/plans/autonomy.md`)
- [ ] **8** Integration verify 5 (`agent/integration-verify-5`)
- [ ] **9** Merge-backlog lander (49 branches landed 21:56;
      land the rest serially)
- [ ] **10** Strict exact-optional slice 8 (slice 7 landed:
      347 diagnostics, zero TS2375/TS2379, baseline 395 → 347)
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
      secret-scan + hotspot-rank done; remaining items need
      Patrik dependency picks or GitHub push)
- [ ] **2h** Integration verify 5 (`agent/integration-verify-5`)
- [ ] **2i** Merge-backlog lander (land unmerged branches serially)
- [ ] **2j** Strict exact-optional slice 8 (slice 7 built: 347 diagnostics,
      zero TS2375/TS2379, baseline 395 → 347)
- [ ] **2k** Repository 39 — orgs i18n, last deep surface (170/6)
- [ ] **2l** Document §6 Layout (`agent/document-layout`; §5 Design built)
- [ ] **2m** Vector 24 (slice 23 built: 377/337, stroke completion)
- [ ] **2n** 3D 27 (`agent/blender-parity-slice27`; 25+26 built stacked)
- [ ] **2p** PCB 34 built (`agent/pcb-parity-slice34` stacked on 33: 388/143, design blocks + cleanup)
- [ ] **2o** CAD 31 built (`agent/cad-parity-slice31` off main tip:
      draft/combine/move/align depth: 533/185); next §3 solver or
      §4 bodies/components
- [ ] **2p** PCB 32 (slice 31 built: 361/170, board sync)
- [ ] **2q** Music 32 (slice 31 built: 262/226, queue context)
- [ ] **2r** Video 24 (`agent/video-parity-slice24`; 23 built: 242/232)
- [ ] **2s** Image 25 — §40 Print & Prepress (merging)
- [ ] **2t** VS Code next7 (`agent/vscode-next7`; next5/next6 built)
- [ ] **2u** Sheet 5 (slice 4 built: 23/831, rules UI)
- [ ] **2v** Slide 5 (slice 4 built: 31/565, File/backstage)

## ✨ Active

Features (Patrik direct requests) and parity slices, in priority
order.

- [ ] **11** Remote tab: full in-app Tailscale client managed in
      Dockflow, merged with SSH host management — slices 1–5 merged
      (managed per-account tailscaled, login/auth-key, Serve/Funnel,
      peers/ping/exit node/routes/DNS, taildrop, netcheck/whois,
      account switching, tailnet lock, health/cert domains);
      next slice running, live login/serve verification needs
      Patrik's auth
- [ ] **12** Desktop tiling + floating windows, both first-class —
      slice 1 merged, slices 2–3 built (per-workspace tiling memory,
      overview mini-maps, drag-swap/snap, window rules + editor),
      slice 4 running
- [ ] **13** Zed theme/profile (`agent/zed-profile` built,
      merge-pending) — Zed One Dark/Light exact hex as layer data,
      Zed theme JSON import
- [ ] **14** Repository 46 built merge-pending (41 enterprise
      routing, 42 discussion depth, 43 review threads, 44 Dependabot
      fix PR, 45 discussion comment actions, 46 review comment
      edit/delete/reactions: 171/5; remaining 5 boxes have no
      GitHub API)
- [ ] **15** Document next (§5 Design, §6 Layout, §7 References
      built merge-pending: 192/599 on stack)
- [ ] **16** Vector 28 (27+28 merged/built: 431/283, §18 view)
- [ ] **17** 3D 32 (29 physics + 30 rigging + 31 animation merged; §14 grease pencil next)
- [ ] **16** Vector 31 (28 merged, 29+30+31 built merge-pending: 458/256, §23 preferences + §24 accessibility + §25 i18n)
- [ ] **16** Vector 33 (28 merged, 29+30+31+32+33 built merge-pending: 468/246, §23 preferences + §24 accessibility + §25 i18n + §26 formats + §27 core engine)
- [ ] **17** 3D 29 (25–28 merged, geometry nodes + particles/world)
- [ ] **18** CAD 33 built merge-pending (553/165, §6 form sculpting;
      stacked on slice 32 §5 surface, slice 31 draft/combine below)
- [ ] **19** PCB 37 (36 merged: 400/131, design-rule settings)
- [ ] **20** Music 34 (31–33 built stacked: 281/207, free sources
      live-verified)
- [ ] **21** Video 32 (29+30+31 merged: 306/168, home/storage + menus + effects)
- [ ] **22** Image 31 (30 built stacked, §45 selection & masking,
      368 image tools; compound boxes 0/652 by convention)
- [ ] **23** VS Code next9 (next7+next8 built stacked: 272/379,
      colour keys + commands batch 2)
- [ ] **24** Sheet 12 (slice 11 built: 112/742, Home formatting)
- [ ] **25** Slide 7 (4–6 built stacked: 52/544)

## 📦 Backlog

Order (Patrik 22:02): Styling, Repository, God-files, Autonomy,
Strict-plus first, then the rest. Parity merged main measured
2,298 checked / 5,012 open; branch stacks raise counts before
merge.

- [ ] **26** Styling engine 238/37 (`docs/STYLING-ENGINE.md`) —
      rail overflow, zoom, region density and the remaining
      customisation depth
- [ ] **27** Repository 171/5 — remaining 5 boxes have no GitHub
- [ ] **3a** Sheet 19/835 — largest backlog; Home clipboard/font/alignment,
      File backstage remainder
- [ ] **3b** Slide 23/573 — Clipboard, Font/Paragraph depth
- [ ] **3c** Image 0/602 — compound boxes unchecked by convention, slices
      1–25 landed; §40 prepress, then remaining sections
- [ ] **3d** 3D Model 0/715 — same convention, slices 1–26 landed; image
      editor scopes, geometry nodes
- [ ] **3e** Document 162/627 — §6 Layout active, §3 Text/Symbols merging,
      §9 Comments, sections
- [ ] **3f** VS Code 178/475 — long-tail keys, debug/testing/extensions,
      Light Modern + visual suite, Codicons/Seti decision
- [ ] **3g** Vector 372/342 — Type remainder, Transforms/envelopes, Patterns
- [ ] **3h** CAD 553/165 — export landed on stack; native-format decoders
      are licence decisions
- [ ] **3i** Music 259/229 — playback engine depth, library residency,
      mini player, shell-level playback surviving panel close
- [ ] **3j** Video 235/239 — hotkeys, privacy & safety, OpenSubtitles key
- [ ] **3k** PCB 354/177 — graphics/text + page setup, canvas/navigation
- [ ] **3l** Repository 170/6 — orgs i18n active; 5 boxes have no GitHub
      API (PATs, sessions, pin/unpin, social-preview upload, native
      convert-to-discussion)
- [ ] **28** God-files / code quality: splits remaining —
      `github.ts`, `video.ts` (built merge-pending), `image-core.ts`
      (max-file-lines ratchet), `App.tsx` panel extraction;
      one-function-per-file everywhere
- [ ] **29** Autonomy: Stryker/fast-check/type-aware lint (Patrik
      dependency picks), Renovate/CI activation on push;
      worktree/branch audit done merge-pending (174 safe-remove
      worktrees at first run — apply after merge)
      dependency picks), Renovate/CI activation on first GitHub
      push; flaky-quarantine gate built merge-pending
      (`agent/autonomy-flaky-quarantine`)
      worktree/branch audit merged (174 safe-remove worktrees at
      first run — apply); autonomy metrics built merge-pending
      merge-forecast done merge-pending (land cleanest first —
      `bun scripts/merge-forecast.ts` before integrating)
- [ ] **30** Strict-plus: exact-optional mass → adopt flag; then
      `noUncheckedIndexedAccess` baseline 13,286
- [ ] **31** Sheet 112/742 — largest
      backlog; Sort & Filter / Data Tools, Charts
- [ ] **32** Slide 23/573 merged (52/544 on stack) — Paragraph and
      remaining sections
- [ ] **33** Image 0/652 — compound boxes unchecked by convention,
      slices 1–30 built; deepen partials (live glyph shaping,
      presence transport, learned matting), flip compound clauses
- [ ] **34** 3D Model 0/715 — same convention, slices 1–31 built/merged;
      curve/volume nodes, simulation/repeat zones, image scopes
- [ ] **35** Document 162/627 merged (192/599 on stack) — §8
      Mailings, §9 Review, sections
- [ ] **36** VS Code 186/467 merged (272/379 on stack) — long-tail
      keys, debug/testing/extensions, Light Modern + visual suite,
      Codicons/Seti decision
- [ ] **37** Vector 468/246 — verification, customisation,
      effects raster gallery, perspective draw/handles
- [ ] **38** CAD 481/237 — sketch remainder, solid modelling;
      native-format decoders are licence decisions
- [ ] **39** Music 259/229 merged (281/207 on stack) — library
      residency, catalogue/acquisition, shell-level playback
      surviving panel close
- [ ] **40** Video 306/168 — §32 and-more, §35 encoding matrix; OpenSubtitles key
- [ ] **41** PCB 400/131 — placement/routing
      remainder, canvas/navigation
- [ ] **42** UX 27/185 boxes (`docs/UX-IMPROVEMENTS.md`; phases
      through 52 merged, boxes lag phase work)

## 🔀 Integration / merge-pending

Land serially via `bun scripts/merge-queue.ts <branch>` once main is
clean, stacks tip-first; expect changelog/what's-new union conflicts
(split fused what's-new entries, restore `date:`/`title:`), i18n keys
re-homed into split locale files. API restart when server procedures
change, db:push when schema changes, verify health, hard-reload note.
Most `agent/*` branches are stale already-merged stacks — verify
ancestry, never blind-merge, clean up when safe.

- [ ] **43** Parity stacks: document
      design/layout/references/arrange, music 31–34,
      sheet 4–8, slide 4–7, vector 23–26, video 25,
      vscode next7/next8/next9, image 27
- [ ] **44** Features: desktop-tiling 2/3/4, zed-profile
      (remote-tailscale 1–5 merged)
- [ ] **45** Styling: rail-overflow-menu
      (region-density + older styling stack landed)
- [ ] **46** UX phases 47/48/49/50/51/53 (52 merged)
- [ ] **47** Code-quality splits: github, github-wiki, video,
      music-social, sheet (+ older splits landed 21:56)
- [ ] **48** Strict exact-optional 8, integration-verify-5
- [ ] **49** Full verify on a quiet tree (build/bundle/headless/e2e/
      typecheck/docs); ratchets over baseline — biomeIgnore,
      paletteColorClasses, anyAnnotation, tsExpectError, maxFileLines,
      filesOver800/1200Lines, agentsMdLines (tier-3: never raise
      baselines); theme-drift FAILs; contrast/knip baseline shrinks
- [ ] **50** Delete test accounts; flip UX boxes after screenshot
      evidence; latency re-verify against perf budget

## 🙋 Decisions

Waiting on Patrik.

- [ ] **51** `.env` keys (never chat): Google OAuth client (redirect
      `http://127.0.0.1:5173/api/auth/callback/google`), AI provider
      key, `DOCKFLOW_MCP_TOKEN`, `OPENSUBTITLES_API_KEY` + account;
      Apple sign-in needs paid developer account + verified HTTPS
      domain. After keys: restart API, test sign-in/linking/data pulls
- [ ] **52** Codicons / Seti file icons bundled dependency (VS Code profile)
- [ ] **53** CAD solver: custom LM vs planegcs confirmation
- [ ] **54** Stryker mutation + fast-check installs; type-aware lint
- [ ] **55** Document align shortcuts Ctrl+L/E/R/J conflict
- [ ] **56** Image AI model sourcing, proprietary RAW decoder, HEIC/JXL/
      EXR/HDR/PSB + Adobe-binary preset decoders
- [ ] **57** Vector DWG decoder; licensed colour books (Pantone etc.)
- [ ] **58** CAD native-format decoders (SAT/Parasolid/Fusion/Inventor/
      SolidWorks/CATIA/NX/Creo/DWG/Rhino/SketchUp), manufacturer
      search provider
- [ ] **59** Music: MIDI/tracker/TAK, Chromaprint/AcoustID key, scrobble
      keys (Last.fm/ListenBrainz/Jamendo/Genius)
- [ ] **60** AGPL/GPL licence decisions if commercialising (MuPDF, ffmpeg
      GPL, Essentia, libredwg)
- [ ] **61** Companion browser extension (deferred by Patrik)
- [ ] **62** Integration-verify tier-3 gate-script/baseline changes review
- [ ] **63** Annie connection: how Dockflow connects to the other target,
      whether merge/publish/delete hard gates apply here, timezone
      Bratislava vs Prague, comms style; relationship to Patrik
      Marius still unstated. Ongoing project-exchange rule saved
      21:48; no workflow changes until Patrik decides

## 🛠️ Infra

- [ ] **64** ensure-stack reinstalls after VM replacement: CAD kernel venv,
      aria2, yt-dlp (ngspice done)
- [ ] **65** Backup/restore + production serving (backup previously
      declined; public GitHub push now instructed)
- [ ] **66** Pre-commit hook inactive (`core.hooksPath=/dev/null` runtime-set;
      enforcement is dispatch/merge-queue/guard — do not retry)
- [ ] **67** Live client: Mac 127.0.0.1:5173 + tailnet Serve :8443 +
      Space; stack self-recovers (systemd + watchdog); health
      flapping from parallel API restarts is known

## ✅ Done recently (2026-12-27)

- [x] **68** Repository 37–40 merged — i18n complete (171/5,
      2,165 `repository.*` keys EN/CS/SK)
- [x] **69** Music 30 merged — library health (259/229)
- [x] **70** PCB 29–32 merged — hierarchy, annotation + live ERC,
      board sync, schematic graphics (371/160)
- [x] **71** Vector 22 merged — §8 Gradients complete (372/342)
- [x] **72** Image 24–27 merged — §39 edge states, §40 prepress,
      §41 detail, §42 interactive surfaces (351 image tools)
- [x] **73** Integration verify 1–4 merged — 66 pass/8 fail, coverage 86.2%
- [x] **74** UX 46 + 52 merged — form-error adoption waves
- [x] **75** Styling theme-import + minimize/genie merged — Windows
      `.theme`, Windows Terminal, iTerm2, Zed imports as colour
      profiles; window minimize effect
- [x] **76** Client crash fixes — missing imports, i18n missing
      braces (blank-client root cause), health green
- [x] **77** Full briefing + follow-up shared with Annie (Patrik
      approved; ongoing-exchange rule saved)
- [x] **78** museic v0.1.0 installed on iPhone 15 Pro, pushed to GitHub
- [x] **79** Tiling + floating slice 1 merged (`337785ff`)
- [x] **80** Remote/Tailscale slices 1–5 merged — managed client,
      taildrop, diagnostics, account switching, health/certs
- [x] **81** CAD 21–25 merged — collaboration, import, export,
      viewport, sketch geometry (481/237)
- [x] **82** Video 23+24 merged — interface/customisation, hotkeys
      (254/220)
- [x] **83** Merge backlog landed — 49 branches serially, health green
- [x] **84** Autonomy: visual regression, import boundaries, nested
      per-area AGENTS.md merged
- [x] **85** 3D 25–28 merged — node groups, world/light, geometry
      nodes, particles
- [x] **86** PCB 33+34 merged — board setup/stackup, design rules
      (388/143)
- [x] **87** Styling region-density + code-quality theme catalogue
      merged; pinned-shell fix merged
- [x] **95** `docs/` renamed to `.agents/notes/`, root `docs` symlink
      kept so existing `docs/…` references resolve (Patrik 22:54)
