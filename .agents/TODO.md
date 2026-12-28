# TODO — Dockflow canonical todo list

Patrik's rules (2026-12-27 21:46; table format 22:07–22:09): this
file is the single canonical todo list. When Patrik asks for the todo
list, the answer is this file, complete — absolutely everything, no
abbreviated sample. Every slice/agent completion, merge, new request
and decision updates this file in the same change (see
`.agents/AGENTS.md`).

**Format:** one table for everything. **Priority** is a shared rating
across all sections: **P0** critical/blocking now, **P1** high,
**P2** normal, **P3** later/deferred, **—** done. **Active** is
yes/no — Priority-track items are active (yes), as are Urgent and
Active items; Backlog/Integration/Decisions/Infra are no until
picked up, Done is no. **Branch** names the branch/worktree/agent
slice currently carrying the item, or —. **Related artefacts** links
the plan/ADR/parity doc/branch/worktree for the row. Numbers are
stable and globally unique (e.g. "move 14 above 3"): moving a row
changes its position, never its number; completed/removed numbers
are never reused, and new rows take the next unused number. Row
order is the priority order within the shared rating. Counts are
checked/open from the parity/programme checklists on merged main;
branch stacks raise several counts before merge (noted per row).
Parity counts below are checked/open per row (merged or built stack, labelled).
Last reorganised: 2026-12-27 23:14 CET. Canonical file `.agents/TODO.md`, symlinked at repo root as `PLAN.md` (Patrik 22:54).

| # | Item | Section | Priority | Active | Branch | Related artefacts | Status/counts |
|---|---|---|---|---|---|---|---|
| 1 | Client blank-screen fix — fused imports/JSX on main (PinnedApps, ShellLayout, App, i18n) + API crash-loop (duplicate exports in `src/server/chat.ts`) | 🚨 Urgent | P0 | yes | urgent fix agent | `src/components/PinnedApps.tsx`, `src/server/chat.ts` | Console errors fixed merged `34234fa0`; i18n fusion fixed + headless clean 23:12; icons/409/animateOnHover landing (#88); hard-reload |
| 3 | This TODO table + `PLAN.md` symlink landing | 🚨 Urgent | P1 | yes | `agent/todo-table-plan-land` | `.agents/TODO.md`, `PLAN.md`, `.agents/AGENTS.md` | Table columns #/Item/Section/Priority/Active/Branch/Related/Status; landing 23:14 |
| 4 | Styling next slice | 🎯 Priority | P1 | yes | styling slice agent | `docs/STYLING-ENGINE.md`, `agent/styling-rail-overflow-menu` | ~239 checked / 36 open; shell-compact + rail-overflow/zoom built merge-pending (#88) |
| 5 | UX phase 54 | 🎯 Priority | P1 | yes | UX slice agent | `docs/UX-IMPROVEMENTS.md`, `docs/plans/ux-phase52.md` | 52 merged; 53 + earlier phases built merge-pending; boxes ~25–27/185 |
| 6 | Code-quality next split | 🎯 Priority | P1 | yes | code-quality slice agent | `docs/CODE-QUALITY.md`, `agent/code-quality-github`, `agent/code-quality-video` | GitHub + video splits built merge-pending; browser-engine + theme splits merged |
| 7 | Autonomy next slice | 🎯 Priority | P2 | yes | autonomy slice agent | `docs/plans/autonomy.md`, `scripts/secret-scan.ts` | Visual regression, import boundaries, nested AGENTS, secret-scan gate merged; remaining items are Patrik dependency picks |
| 8 | Integration verify 7 | 🎯 Priority | P1 | yes | `agent/integration-verify-5` stack | `scripts/verify.ts`, `docs/plans/autonomy.md` | Verify 6 merged `34234fa0` (74 pass/18 fail/3 skip); verify 7 running |
| 9 | Merge lander + branch/worktree cleanup | 🎯 Priority | P0 | yes | `agent/cleanup-auto` | `scripts/cleanup-branches.ts`, `scripts/merge-queue.ts` | Automated parallel cleanup (`bun run cleanup:branches -- --apply`, local+remote, ancestry+open-PR+dirty+age guards); GitHub default=dev, delete-branch-on-merge on; remote 280→~114, remainder mostly unmerged stacks (ancestry check) |
| 10 | Strict exact-optional slice 9 | 🎯 Priority | P2 | yes | strict slice agent | `docs/plans/autonomy.md` | Slice 8 built merge-pending (server chunk 186→0); baseline 347 pending quiet measurement |
| 11 | Remote tab: full in-app Tailscale client managed in Dockflow, merged with SSH host management | ✨ Active | P1 | yes | Remote slice agent | `docs/plans/remote-tailscale.md`, ADR-0032 `docs/adr/0032-managed-tailscaled-remote-tab.md`, `src/panels/RemotePanel.tsx` | Slices 1–5 merged (managed per-account tailscaled, login/auth-key, Serve/Funnel, peers/ping/exit node/routes/DNS, taildrop, netcheck/whois, account switching, tailnet lock, health/certs); live login/serve verification needs Patrik's auth |
| 12 | Desktop tiling + floating windows, both first-class | ✨ Active | P1 | yes | tiling stack agent | `docs/plans/desktop-tiling.md` | Slices 1–6 merged; 7–12 built merge-pending; slice 13 next |
| 13 | Zed theme/profile — Zed One Dark/Light exact hex as layer data, Zed theme JSON import | ✨ Active | P2 | yes | `agent/zed-profile` | `agent/zed-profile` (plan + `profiles/zed/` on branch) | Built, merge-pending |
| 14 | Repository 48 | ✨ Active | P3 | yes | Repository slice agent | `docs/parity/github.md`, `docs/plans/github-client.md`, `docs/plans/github-i18n.md` | 171 checked / 5 open; 47 built merge-pending, 48 respawn needed |
| 15 | Document next | ✨ Active | P2 | yes | Document slice agent | `docs/parity/document.md`, `agent/document-design`, `agent/document-layout`, `agent/document-references`, `agent/document-arrange` | §16 Equations built on agent/document-equations (318/471 on branch); Design/References/Mailings/Sections/Tables/Lists merge-pending |
| 16 | Vector 34 | ✨ Active | P2 | yes | Vector slice agent | `docs/parity/illustrator.md`, `docs/plans/vector-patterns.md`, `docs/plans/vector-transforms.md`, `docs/plans/vector-type.md` | 468 checked / 246 open (slice 33 merged); 34 running |
| 17 | 3D 35 | ✨ Active | P3 | yes | 3D slice agent | `docs/parity/blender.md`, `docs/plans/blender-geometry-nodes.md`, `docs/plans/blender-particles.md` | Compound 0/715; slices 32–34 built merge-pending, 35 running |
| 18 | CAD 31 | ✨ Active | P2 | yes | CAD slice agent | `docs/parity/fusion360.md`, `docs/plans/cad-viewport.md`, `docs/plans/cad-sketch-geometry.md`, `docs/plans/cad-export.md` | 528 checked / 190 open; slice 30 merged, 31 next |
| 19 | PCB 40 | ✨ Active | P2 | yes | PCB slice agent | `docs/parity/kicad.md`, `docs/plans/kicad-board-setup.md`, `docs/plans/kicad-annotation-erc.md` | 421 checked / 110 open built; 37–39 merge-pending, 40 running |
| 20 | Music 42 | ✨ Active | P2 | yes | Music slice agent | `docs/parity/music.md`, `docs/plans/music-app.md`, `docs/plans/music-library-health.md` | 343 checked / 145 open built; 38–41 merge-pending, 42 running |
| 21 | Video 34 | ✨ Active | P2 | yes | Video slice agent | `docs/parity/video.md`, `docs/plans/video-hotkeys.md`, `docs/plans/video-player.md` | 315 checked / 159 open built; 32–33 merge-pending, 34 running |
| 22 | Image 34 | ✨ Active | P3 | yes | Image slice agent | `docs/parity/photoshop.md`, `docs/plans/image-prepress.md`, `docs/plans/image-detail-verification.md` | Compound 0/688; slices 31–33 built merge-pending, 34 running |
| 23 | VS Code next17 | ✨ Active | P2 | yes | VS Code slice agent | `docs/parity/vscode.md`, `docs/plans/vscode-profile.md`, `agent/vscode-next10` | 345 checked / 306 open built; next7–16 merge-pending, next17 running |
| 24 | Sheet 14 | ✨ Active | P2 | yes | Sheet slice agent | `docs/parity/sheet.md`, `docs/plans/sheet-app.md` | 126 checked / 728 open built; 12–13 merge-pending, 14 running |
| 25 | Slide 12 | ✨ Active | P2 | yes | Slide slice agent | `docs/parity/slide.md`, `docs/plans/slide-app.md` | 110 checked / 487 open built; 4–11 need port onto split SlidePanel, 12 running |
| 26 | Styling engine — rail overflow, zoom, region density, remaining customisation depth | 📦 Backlog | P1 | no | — | `docs/STYLING-ENGINE.md` | ~239 checked / 36 open |
| 27 | Repository remainder — 5 boxes with no GitHub API (PATs, sessions, pin/unpin, social-preview upload, native convert-to-discussion) | 📦 Backlog | P3 | no | — | `docs/parity/github.md` | 171 checked / 5 open |
| 28 | God-files / code quality splits remaining — `github.ts`, `video.ts`, `image-core.ts`, `App.tsx` panel extraction; one-function-per-file everywhere | 📦 Backlog | P1 | no | — | `docs/CODE-QUALITY.md`, `agent/code-quality-github`, `agent/code-quality-video` | GitHub/video splits built merge-pending; max-file-lines ratchet over baseline |
| 29 | Autonomy remainder — Stryker/fast-check/type-aware lint (Patrik dependency picks), Renovate/CI activation on first GitHub push | 📦 Backlog | P2 | no | — | `docs/plans/autonomy.md` | Blocked on picks (#54) and push (#2) |
| 30 | Strict-plus — exact-optional mass → adopt flag; then `noUncheckedIndexedAccess` | 📦 Backlog | P2 | no | — | `docs/plans/autonomy.md` | exact-optional baseline 347 diagnostics; noUncheckedIndexedAccess baseline 13,286 |
| 31 | Sheet backlog — Sort & Filter / Data Tools, Charts (largest backlog) | 📦 Backlog | P2 | no | — | `docs/parity/sheet.md`, `docs/plans/sheet-app.md` | 126 checked / 728 open built |
| 32 | Slide backlog — Paragraph and remaining sections | 📦 Backlog | P2 | no | — | `docs/parity/slide.md`, `docs/plans/slide-app.md` | 110 checked / 487 open built; port needed |
| 33 | Image backlog — deepen partials (canvas surfaces, co-edit), flip compound clauses | 📦 Backlog | P3 | no | — | `docs/parity/photoshop.md` | 0 checked / 688 open compound; slices 1–33 built |
| 34 | 3D Model backlog — curve/volume nodes, simulation/repeat zones, image scopes | 📦 Backlog | P3 | no | — | `docs/parity/blender.md` | 0 checked / 715 open, same convention; slices 1–28 merged |
| 35 | Document backlog — §8 Mailings, §9 Review, sections | 📦 Backlog | P2 | no | — | `docs/parity/document.md` | §16 Equations merge-pending; next §17 Accessibility |
| 36 | VS Code backlog — long-tail keys, debug/testing/extensions, Light Modern + visual suite, Codicons/Seti decision | 📦 Backlog | P2 | no | — | `docs/parity/vscode.md`, `docs/plans/vscode-profile.md` | 345 checked / 306 open built |
| 37 | Vector backlog — Transforms/envelopes, file formats, customisation | 📦 Backlog | P2 | no | — | `docs/parity/illustrator.md`, `docs/plans/vector-transforms.md` | 468 checked / 246 open |
| 38 | CAD backlog — sketch remainder, solid modelling; native-format decoders are licence decisions | 📦 Backlog | P2 | no | — | `docs/parity/fusion360.md` | 528 checked / 190 open |
| 39 | Music backlog — library residency, catalogue/acquisition, shell-level playback surviving panel close | 📦 Backlog | P2 | no | — | `docs/parity/music.md`, `docs/plans/music-app.md` | 343 checked / 145 open built |
| 40 | Video backlog — privacy & safety, OpenSubtitles key | 📦 Backlog | P3 | no | — | `docs/parity/video.md`, `docs/plans/video-player.md` | 315 checked / 159 open built |
| 41 | PCB backlog — custom design rules, placement/routing remainder | 📦 Backlog | P2 | no | — | `docs/parity/kicad.md` | 421 checked / 110 open built |
| 42 | UX checklist boxes (lag phase work) | 📦 Backlog | P2 | no | — | `docs/UX-IMPROVEMENTS.md` | 27 checked / 185 open; phases through 52 merged |
| 43 | Land parity stacks serially (tip-first, union-resolve changelog/what's-new, re-home i18n keys) | 🔀 Integration | P1 | no | — | `scripts/merge-queue.ts`, `agent/document-references`, `agent/music-parity-slice34`, `agent/sheet-parity-slice8`, `agent/slide-parity-slice7`, `agent/vector-parity-slice26`, `agent/video-parity-slice25`, `agent/vscode-next10` | Land stacks via PRs into dev, tip-first (see Active rows for current stacks) |
| 44 | Land feature branches | 🔀 Integration | P1 | no | — | `scripts/merge-queue.ts`, `agent/desktop-tiling-slice4`, `agent/zed-profile` | Tiling 7–12, Zed, version, floating, location-icon, chips, setup redesign |
| 45 | Land styling branches | 🔀 Integration | P1 | no | — | `scripts/merge-queue.ts`, `agent/styling-rail-overflow-menu`, `docs/STYLING-ENGINE.md` | Rail-overflow-menu (region-density + older styling stack landed) |
| 46 | Land UX phases | 🔀 Integration | P2 | no | — | `scripts/merge-queue.ts`, `docs/UX-IMPROVEMENTS.md` | Phases 47/48/49/50/51/53 (52 merged) |
| 47 | Land code-quality splits | 🔀 Integration | P2 | no | — | `scripts/merge-queue.ts`, `agent/code-quality-github`, `agent/code-quality-video`, `docs/CODE-QUALITY.md` | GitHub, github-wiki, video, music-social, sheet (+ older splits landed 21:56) |
| 48 | Land strict + integration-verify branches | 🔀 Integration | P1 | no | — | `scripts/merge-queue.ts`, `agent/integration-verify-5` | Strict exact-optional 8, integration-verify-5 |
| 49 | Full verify on a quiet tree (build/bundle/headless/e2e/typecheck/docs); ratchets over baseline (tier-3: never raise baselines); theme-drift FAILs; contrast/knip baseline shrinks | 🔀 Integration | P1 | no | — | `scripts/verify.ts`, `docs/plans/autonomy.md` | biomeIgnore, paletteColorClasses, anyAnnotation, tsExpectError, maxFileLines, filesOver800/1200Lines, agentsMdLines over baseline |
| 50 | Delete test accounts; flip UX boxes after screenshot evidence; latency re-verify against perf budget | 🔀 Integration | P3 | no | — | `docs/UX-IMPROVEMENTS.md`, `scripts/perf-budget.ts` | Cleanup after merges settle |
| 51 | `.env` keys (never chat): Google OAuth client, AI provider key, `DOCKFLOW_MCP_TOKEN`, `OPENSUBTITLES_API_KEY` + account; Apple sign-in needs paid developer account + verified HTTPS domain | 🙋 Decisions | P1 | no | — | Dockflow `.env` | After keys: restart API, test sign-in/linking/data pulls; Google redirect `http://127.0.0.1:5173/api/auth/callback/google` |
| 52 | Codicons / Seti file icons bundled dependency (VS Code profile) | 🙋 Decisions | P2 | no | — | `docs/parity/vscode.md`, `profiles/vscode/` | Icon-pack import exists; bundling is the pick |
| 53 | CAD solver: custom LM vs planegcs confirmation | 🙋 Decisions | P2 | no | — | `docs/parity/fusion360.md` | Custom solver shipped; confirmation pending |
| 54 | Stryker mutation + fast-check installs; type-aware lint | 🙋 Decisions | P2 | no | — | `docs/plans/autonomy.md` | Dependency picks, discuss trade-offs first |
| 55 | Document align shortcuts Ctrl+L/E/R/J conflict | 🙋 Decisions | P3 | no | — | `docs/parity/document.md` | Shortcut conflict needs Patrik call |
| 56 | Image AI model sourcing, proprietary RAW decoder, HEIC/JXL/EXR/HDR/PSB + Adobe-binary preset decoders | 🙋 Decisions | P3 | no | — | `docs/parity/photoshop.md` | Status-only until decoder/licence picks |
| 57 | Vector DWG decoder; licensed colour books (Pantone etc.) | 🙋 Decisions | P3 | no | — | `docs/parity/illustrator.md` | Status-only until picks |
| 58 | CAD native-format decoders (SAT/Parasolid/Fusion/Inventor/SolidWorks/CATIA/NX/Creo/DWG/Rhino/SketchUp), manufacturer search provider | 🙋 Decisions | P3 | no | — | `docs/parity/fusion360.md`, `docs/plans/cad-import.md` | Status-only until picks |
| 59 | Music: MIDI/tracker/TAK, Chromaprint/AcoustID key, scrobble keys (Last.fm/ListenBrainz/Jamendo/Genius) | 🙋 Decisions | P3 | no | — | `docs/parity/music.md`, `docs/plans/music-formats.md` | Keys go in `.env`, never chat |
| 60 | AGPL/GPL licence decisions if commercialising (MuPDF, ffmpeg GPL, Essentia, libredwg) | 🙋 Decisions | P1 | no | — | `docs/parity/illustrator.md`, `docs/parity/video.md` | Sharper now the repo is going public (#2) |
| 61 | Companion browser extension | 🙋 Decisions | P3 | no | — | `docs/plans/browser-keychain-trust-boundary.md`, ADR-0014 `docs/adr/0014-scramjet-browser-deferred-extension.md` | Deferred by Patrik |
| 62 | Integration-verify tier-3 gate-script/baseline changes review | 🙋 Decisions | P1 | no | — | `scripts/verify.ts`, `agent/integration-verify-5` | Genuine fixes, baselines only shrunk; flagged for review |
| 63 | Annie connection: how Dockflow connects to the other target, merge/publish/delete hard gates here, timezone Bratislava vs Prague, comms style; relationship to Patrik Marius still unstated | 🙋 Decisions | P1 | no | — | Annie connection (ongoing-exchange rule saved 21:48) | Unanswered: relationship, coordination role, ratified target, gates, Prague/Bratislava, OLED/no-purple |
| 64 | ensure-stack reinstalls after VM replacement: CAD kernel venv, aria2, yt-dlp (ngspice done) | 🛠️ Infra | P2 | no | — | `ops/ensure-stack.sh`, `ops/systemd/` | Manual recovery: `ops/ensure-stack.sh` |
| 65 | Backup/restore + production serving | 🛠️ Infra | P2 | no | — | `ops/ensure-stack.sh` | Backup previously declined; public GitHub push now instructed |
| 66 | Pre-commit hook inactive (`core.hooksPath=/dev/null` runtime-set; enforcement is dispatch/merge-queue/guard — do not retry) | 🛠️ Infra | P3 | no | — | `scripts/merge-queue.ts`, `scripts/worktree-guard.ts` | Known, accepted |
| 67 | Live client: Mac 127.0.0.1:5173 + tailnet Serve :8443 + Space; stack self-recovers (systemd + watchdog) | 🛠️ Infra | P1 | no | — | `ops/tunnel.sh`, `ops/systemd/`, Dockflow Live Client Space | Health green after i18n fix 23:12; load from parallel agents is the risk |
| 68 | Repository 37–40 merged — i18n complete | ✅ Done | — | no | — | `docs/parity/github.md`, `docs/plans/github-i18n.md` | 171 checked / 5 open, 2,165 `repository.*` keys EN/CS/SK |
| 69 | Music 30 merged — library health | ✅ Done | — | no | — | `docs/parity/music.md`, `docs/plans/music-library-health.md` | 259 checked / 229 open |
| 70 | PCB 29–32 merged — hierarchy, annotation + live ERC, board sync, schematic graphics | ✅ Done | — | no | — | `docs/parity/kicad.md` | 371 checked / 160 open at merge |
| 71 | Vector 22 merged — §8 Gradients complete | ✅ Done | — | no | — | `docs/parity/illustrator.md`, `docs/plans/vector-gradients.md` | 372 checked / 342 open at merge |
| 72 | Image 24–26 merged — §39 edge states, §40 prepress, §41 detail verification | ✅ Done | — | no | — | `docs/parity/photoshop.md`, `docs/plans/image-prepress.md`, `docs/plans/image-detail-verification.md` | 346 image tools |
| 73 | Integration verify 1–4 merged | ✅ Done | — | no | — | `scripts/verify.ts` | 66 pass / 8 fail, coverage 86.2% |
| 74 | UX 46 + 52 merged — form-error adoption waves | ✅ Done | — | no | — | `docs/UX-IMPROVEMENTS.md` | — |
| 75 | Styling theme-import + minimize/genie merged — Windows `.theme`, Windows Terminal, iTerm2, Zed imports; window minimize effect | ✅ Done | — | no | — | `docs/STYLING-ENGINE.md` | — |
| 76 | Client crash fixes — missing imports, i18n missing braces (blank-client root cause), health green | ✅ Done | — | no | — | `src/i18n/index.ts` | Hard-reload after merges |
| 77 | Full briefing + follow-up shared with Annie (Patrik approved; ongoing-exchange rule saved) | ✅ Done | — | no | — | Annie connection | — |
| 78 | museic v0.1.0 installed on iPhone 15 Pro, pushed to GitHub | ✅ Done | — | no | — | `~/workspace/projects/museic` | Behaviour (background/lock-screen/swipe) not yet verified by Patrik |
| 79 | Tiling + floating slice 1 merged | ✅ Done | — | no | — | `docs/plans/desktop-tiling.md` | `337785ff` |
| 80 | Remote/Tailscale slices 1–5 merged — managed client, taildrop, diagnostics, account switching, health/certs | ✅ Done | — | no | — | `docs/plans/remote-tailscale.md`, ADR-0032 | Live login/serve verification still needs Patrik's auth (#11) |
| 81 | CAD 21–25 merged — collaboration, import, export, viewport, sketch geometry | ✅ Done | — | no | — | `docs/parity/fusion360.md`, `docs/plans/cad-export.md`, `docs/plans/cad-viewport.md` | 481 checked / 237 open |
| 82 | Video 23+24 merged — interface/customisation, hotkeys | ✅ Done | — | no | — | `docs/parity/video.md`, `docs/plans/video-hotkeys.md` | 254 checked / 220 open at merge |
| 83 | Merge backlog landed — 49 branches serially, health green | ✅ Done | — | no | — | `scripts/merge-queue.ts` | 21:56 |
| 84 | Autonomy: visual regression, import boundaries, nested per-area AGENTS.md, secret-scan gate merged | ✅ Done | — | no | — | `docs/plans/autonomy.md`, `scripts/secret-scan.ts` | Secret-scan history sweep clean, 0 findings |
| 85 | 3D 25–28 merged — node groups, world/light, geometry nodes, particles | ✅ Done | — | no | — | `docs/parity/blender.md`, `docs/plans/blender-geometry-nodes.md`, `docs/plans/blender-particles.md` | — |
| 86 | PCB 33+34 merged — board setup/stackup, design blocks/cleanup | ✅ Done | — | no | — | `docs/parity/kicad.md`, `docs/plans/kicad-board-setup.md` | 388 checked / 143 open |
| 87 | Styling region-density + code-quality theme catalogue merged; pinned-shell fix merged | ✅ Done | — | no | — | `docs/STYLING-ENGINE.md`, `docs/CODE-QUALITY.md` | Theme-drift FAILs 11 → 4 |
| 88 | Shell compact polish + account-menu icons (huge icons screenshot 23:12), layouts.save 409 recovery, animateOnHover DOM leak | 🚨 Urgent | P0 | yes | shell/icons agent | `agent/shell-compact-polish` | Account-menu compact merged `22a27e01`; broader polish screenshot-verified merge-pending; landing priority |
| 89 | Pick-a-look activation fix | ✅ Done | — | no | — | `OnboardingProfilePicker` | Merged `facf7916`, headless click-verified macOS/VS Code/Claude; hard-reload |
| 90 | Protected dev branch (PR-only, worktrees branch off dev, main promotion PR) | ✅ Done | — | no | — | `dev` `7246ede9` | Protection + direct-push rejection verified; live-checkout flip is #2 |
| 91 | Multipackage workspace plan — one package per domain, core views/actions subfolders, apps web/server/cli/mcp/native, one file per feature | 🙋 Decisions | P1 | no | — | `agent/multipackage-plan`, `docs/plans/multipackage-workspace.md` | Planning only, nothing migrated; D2–D8 dialogs pending (D2 linker shown) |
| 92 | App version display (Settings, Dockflow title, VS Code status) | ✨ Active | P2 | yes | `agent/app-version-display` | `package.json` 0.1.0 | Built merge-pending into dev via PR |
| 93 | Dockflow floating windows = macOS/Windows setup (custom controls, scale minimise, liquid glass) | ✨ Active | P2 | yes | `agent/dockflow-floating-windows` | `c39e6d8d` | Built merge-pending; reconcile titlebar visibility with #92 |
| 94 | Windows XP profile (Luna, green start pill, Tahoma) | ✅ Done | — | no | — | `profiles/windows-xp/` | Merged `9e9d7980`, screenshot-verified; hard-reload, pick in Pick a look |
| 95 | `docs/` renamed to `.agents/notes/`, root `docs` symlink | ✅ Done | — | no | — | `.agents/notes/` | Merged `a90ed091` |
| 96 | Todo moved to `.agents/TODO.md`, root symlink `PLAN.md` | 🚨 Urgent | P0 | yes | `agent/todo-table-plan-land` | `PLAN.md` → `.agents/TODO.md` | Landing with #3 table, 23:14 |
| 97 | Login flow production polish — confirm password, strength meter, 2FA (TOTP/passkey) plan | ✨ Active | P1 | yes | login agent | Better Auth, zxcvbn | Running 23:07 |
| 98 | Remove special-case Percy implementation — app is for anyone | ✨ Active | P1 | yes | `agent/assistant-generalise` | Chat/bridge/owner-only surfaces | Running 23:09 |
| 99 | Audit: places app is not designed for anyone (hardcoded Patrik/Percy/Mac/tailnet/account/paths, single-user) | ✨ Active | P1 | yes | `agent/anyone-audit` | Audit doc + PLAN queue | Running 23:10 |
| 100 | Setup modal + panel menu + Settings menu/shortcut chips redesign; Setup readability fix (unreadable 23:13) | ✨ Active | P1 | yes | `agent/setup-panel-redesign`, `agent/settings-menu-chips` | Screenshots in pwtest | Built merge-pending; readability fix running |
| 101 | Location selector icon on the right | ✅ Done | — | no | — | shell location selector | Done (2026-12-28 fan-out brief; not re-verified in rows107/110 slice) |
| 102 | App for anyone — remove owner/agent special cases, hardcoded person/machine/account assumptions | ✨ Active | P1 | yes | — | #98, #99 | Open/in progress elsewhere; not touched in rows107/110 slice |
| 103 | CI — required checks green on dev/main, up-to-date enforcement | 🛠️ Infra | P1 | yes | — | `.github/workflows/ci.yml`, #114 | Partial: up-to-date enforcement merged PR #33 (#114); broader CI health ongoing |
| 104 | Push auth — agent push path to GitHub without manual credentials in chat | 🛠️ Infra | P1 | yes | — | `scripts/github-push.ts` | Open; this slice pushes via `scripts/github-push.ts`, auth outcome recorded on its PR |
| 105 | dev/main flow — protected dev, promotion PR to main | 🔀 Integration | P1 | yes | — | #90, #114 | Partial: dev PR-only + protection verified (#90); main promotion cadence open |
| 106 | App standards — codify/enforce UI + code standards (adjustable everything, icon sizes, spacing, gates) | 📦 Backlog | P1 | no | — | `.agents/AGENTS.md`, `docs/STYLING-ENGINE.md` | Open; standards live in AGENTS/docs, enforcement incremental |
| 107 | Setup outer card cut — flat setup list, no card bg/border/shadow, keep count/progress/hints/dismiss, adjustable geometry | ✨ Active | P1 | yes | `agent/annie-rows107-110` | `src/components/SetupChecklist.tsx`, `src/components/SetupStatusElement.tsx`, `tests/unit/setup-checklist-style.test.ts` | Built in rows107/110 PR into dev; live-view verification pending |
| 108 | Merge-artefact gate — detect/block merge artefacts (fused imports/JSX, duplicate exports) before landing | 🛠️ Infra | P1 | yes | — | `scripts/merge-queue.ts` (not touched here) | Open; explicitly out of rows107/110 scope |
| 109 | museic — native media player follow-through (device behaviour verification, signing) | ✨ Active | P2 | yes | — | #78, `marius-patrik/museic` | Partial: v0.1.0 installed (#78); background/lock-screen/swipe behaviour unverified |
| 110 | Licence + contribution templates — PR/issue templates, README contributing; licence choice itself is Patrik's decision | 🙋 Decisions | P1 | yes | `agent/annie-rows107-110` | `.github/pull_request_template.md`, `.github/ISSUE_TEMPLATE/`, `README.md` | Templates + contributing section built in rows107/110 PR; NO licence added — choice pending Patrik |
| 111 | Tauri desktop — build/signing/pairing for the desktop client | 🛠️ Infra | P2 | no | — | `src-tauri/`, #116 | Partial: scaffold + release workflow exist, unsigned; signing/pairing open |
| 112 | Load — parallel-agent/build load vs live-client latency and perf budgets | 🛠️ Infra | P1 | yes | — | #67, `scripts/perf-budget.ts` | Open; load is the stated risk to the live client (#67), budgets enforced in verify |
| 113 | One shell sidebar — merge activity rail + shell sidebar + secondary tab sidebar into one slot, adjustable width/position/visibility layers | ✨ Active | P1 | yes | `agent/slot-11-one-shell-sidebar` | `docs/plans/one-shell-sidebar.md`, `src/lib/shell-sidebar/resolve-shell-sidebar.ts` | Merged PR #20 into dev; hard-reload |
| 116 | Release assets all platforms server+client, version = commit count (never resets) | 🛠️ Infra | P1 | yes | `agent/release-assets` | `.github/workflows/release.yml`, `docs/plans/release-assets.md` | Workflow+scripts built; first release = dispatch from main after promotion; unsigned (Apple/Windows/updater secrets pending), desktop client-server pairing follow-up |
| 115 | Merge lander: PRs #6/#7/#9/#10/#11/#12/#13/#14/#15/#16/#17/#18/#19/#21 landed into dev via integration PR | ✅ Done | — | no | `agent/merge-lander-20261228` | Union-resolved changelog/whats-new/TODO/i18n; client+server bundle verified | 2026-12-28 |
| 114 | CI up-to-date enforcement + auto-update/rebase workflows — strict required checks dev+main, `Up to date with base` job, push/schedule/dispatch auto-update, `/update-branch` + `/rebase` commands | 🛠️ Infra | P0 | yes | `agent/ci-up-to-date-rebase` | `.agents/notes/plans/ci-up-to-date-branches.md`, `.github/workflows/update-branches.yml`, `scripts/update-pr-branches.ts` | Merged PR #33 into dev; protection + allow_update_branch applied via API |
