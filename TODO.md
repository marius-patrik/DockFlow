# TODO — Dockflow canonical todo list

Patrik's rules (2026-12-27 21:46; table format 22:07–22:09): this
file is the single canonical todo list. When Patrik asks for the todo
list, the answer is this file, complete — absolutely everything, no
Patrik's rules (2026-12-27 21:46; format updated 22:01): this file is
the single canonical todo list. When Patrik asks for the todo list,
the answer is this file, complete — absolutely everything, no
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
Parity merged main measured 2,298 checked / 5,012 open.
Last reorganised: 2026-12-27 22:09 CET.

| # | Item | Section | Priority | Active | Branch | Related artefacts | Status/counts |
|---|---|---|---|---|---|---|---|
| 1 | Client blank-screen fix — fused imports/JSX on main (PinnedApps, ShellLayout, App, i18n) + API crash-loop (duplicate exports in `src/server/chat.ts`) | 🚨 Urgent | P0 | yes | urgent fix agent | `src/components/PinnedApps.tsx`, `src/server/chat.ts` | i18n root cause fixed, health green 21:58; verify headless root non-empty after current merge settles, hard-reload |
| 2 | Push to new public GitHub repo `DockFlow` on Patrik's account (secret scan first, CI activates on push) | 🚨 Urgent | P0 | yes | urgent fix/push agent | `.github/workflows/ci.yml`, `scripts/secret-scan.ts` | Secret-scan history sweep clean (0 findings); push instructed 21:43, running |
| 3 | This TODO list canonicalisation + table format | 🚨 Urgent | P1 | yes | `agent/todo-table-priority` | `TODO.md`, `.agents/AGENTS.md` | Table + shared Priority/Active/Branch/Artefacts columns, 22:07–22:09 |
| 4 | Styling next slice | 🎯 Priority | P1 | yes | styling slice agent | `docs/STYLING-ENGINE.md`, `agent/styling-rail-overflow-menu` | Minimize/genie merged 21:57, 238 checked / 37 open; rail-overflow-menu + region-density built merge-pending |
| 5 | UX phase 54 | 🎯 Priority | P1 | yes | UX slice agent | `docs/UX-IMPROVEMENTS.md`, `docs/plans/ux-phase52.md` | 52 merged; 47–51 + 53 built merge-pending |
| 6 | Code-quality next split | 🎯 Priority | P1 | yes | code-quality slice agent | `docs/CODE-QUALITY.md`, `agent/code-quality-github`, `agent/code-quality-video` | GitHub + video splits built merge-pending; browser-engine + theme splits merged |
| 7 | Autonomy next slice | 🎯 Priority | P2 | yes | autonomy slice agent | `docs/plans/autonomy.md`, `scripts/secret-scan.ts` | Visual regression, import boundaries, nested AGENTS, secret-scan gate merged; remaining items are Patrik dependency picks |
| 8 | Integration verify 6 | 🎯 Priority | P1 | yes | `agent/integration-verify-5` stack | `scripts/verify.ts`, `docs/plans/autonomy.md` | Verify 5 built: 71 pass / 6 fail, 59 syntax fusions repaired, ratchets shrunk; merge priority |
| 9 | Merge-backlog lander — land remaining branches serially | 🎯 Priority | P0 | yes | merge-queue / lander agent | `scripts/merge-queue.ts` | 49 branches landed 21:56; rest land tip-first once main clean |
| 10 | Strict exact-optional slice 8 | 🎯 Priority | P2 | yes | strict slice agent | `docs/plans/autonomy.md` | Slice 7 landed: 347 diagnostics, zero TS2375/TS2379, baseline 395 → 347 |
| 11 | Remote tab: full in-app Tailscale client managed in Dockflow, merged with SSH host management | ✨ Active | P1 | yes | Remote slice agent | `docs/plans/remote-tailscale.md`, ADR-0032 `docs/adr/0032-managed-tailscaled-remote-tab.md`, `src/panels/RemotePanel.tsx` | Slices 1–5 merged (managed per-account tailscaled, login/auth-key, Serve/Funnel, peers/ping/exit node/routes/DNS, taildrop, netcheck/whois, account switching, tailnet lock, health/certs); live login/serve verification needs Patrik's auth |
| 12 | Desktop tiling + floating windows, both first-class | ✨ Active | P1 | yes | `agent/desktop-tiling-slice4` stack | `docs/plans/desktop-tiling.md` | Slice 1 merged; 2–4 built (per-workspace tiling memory, overview mini-maps, drag-swap/snap, window rules + editor, workspace management), merge-pending |
| 13 | Zed theme/profile — Zed One Dark/Light exact hex as layer data, Zed theme JSON import | ✨ Active | P2 | yes | `agent/zed-profile` | `agent/zed-profile` (plan + `profiles/zed/` on branch) | Built, merge-pending |
| 14 | Repository 42 | ✨ Active | P3 | yes | Repository slice agent | `docs/parity/github.md`, `docs/plans/github-client.md`, `docs/plans/github-i18n.md` | 39+40 merged: 171 checked / 5 open, i18n box checked, 2,165 `repository.*` keys EN/CS/SK; 41 built (Enterprise routing); remaining 5 boxes have no GitHub API |
| 15 | Document next | ✨ Active | P2 | yes | Document slice agent | `docs/parity/document.md`, `agent/document-design`, `agent/document-layout`, `agent/document-references`, `agent/document-arrange` | §5 Design, §6 Layout + Arrange, §7 References built merge-pending: 192 checked / 599 open on stack |
| 16 | Vector 27 | ✨ Active | P2 | yes | Vector slice agent | `docs/parity/illustrator.md`, `docs/plans/vector-patterns.md`, `docs/plans/vector-transforms.md`, `docs/plans/vector-type.md` | 23–26 built stacked: 418 checked / 296 open |
| 17 | 3D 29 | ✨ Active | P3 | yes | 3D slice agent | `docs/parity/blender.md`, `docs/plans/blender-geometry-nodes.md`, `docs/plans/blender-particles.md` | 25–28 merged (node groups, world/light, geometry nodes, particles); compound boxes 0 checked / 715 open by convention |
| 18 | CAD 26 | ✨ Active | P2 | yes | CAD slice agent | `docs/parity/fusion360.md`, `docs/plans/cad-viewport.md`, `docs/plans/cad-sketch-geometry.md`, `docs/plans/cad-export.md` | 21–25 merged: 481 checked / 237 open |
| 19 | PCB 35 | ✨ Active | P2 | yes | PCB slice agent | `docs/parity/kicad.md`, `docs/plans/kicad-board-setup.md`, `docs/plans/kicad-annotation-erc.md` | 33+34 merged: 388 checked / 143 open, 391 kicad tools |
| 20 | Music 35 | ✨ Active | P2 | yes | Music slice agent | `docs/parity/music.md`, `docs/plans/music-app.md`, `docs/plans/music-library-health.md` | 31–34 built stacked: 284 checked / 204 open, free sources live-verified |
| 21 | Video 26 | ✨ Active | P2 | yes | Video slice agent | `docs/parity/video.md`, `docs/plans/video-hotkeys.md`, `docs/plans/video-player.md` | 24 merged, 25 built: 262 checked / 212 open |
| 22 | Image 27 | ✨ Active | P3 | yes | Image slice agent | `docs/parity/photoshop.md`, `docs/plans/image-prepress.md`, `docs/plans/image-detail-verification.md` | 25+26 merged (§40 prepress, §41 detail, 346 image tools); compound boxes 0 checked / 602 open by convention |
| 23 | VS Code next | ✨ Active | P2 | yes | VS Code slice agent | `docs/parity/vscode.md`, `docs/plans/vscode-profile.md`, `agent/vscode-next10` | next7–next10 built stacked: 296 checked / 355 open (colour keys, commands, editor options) |
| 24 | Sheet 9 | ✨ Active | P2 | yes | Sheet slice agent | `docs/parity/sheet.md`, `docs/plans/sheet-app.md` | 4–8 built stacked: 45 checked / 809 open |
| 25 | Slide 8 | ✨ Active | P2 | yes | Slide slice agent | `docs/parity/slide.md`, `docs/plans/slide-app.md` | 4–7 built stacked: 66 checked / 530 open |
| 26 | Styling engine — rail overflow, zoom, region density, remaining customisation depth | 📦 Backlog | P1 | no | — | `docs/STYLING-ENGINE.md` | 238 checked / 37 open |
| 27 | Repository remainder — 5 boxes with no GitHub API (PATs, sessions, pin/unpin, social-preview upload, native convert-to-discussion) | 📦 Backlog | P3 | no | — | `docs/parity/github.md` | 171 checked / 5 open |
| 28 | God-files / code quality splits remaining — `github.ts`, `video.ts`, `image-core.ts`, `App.tsx` panel extraction; one-function-per-file everywhere | 📦 Backlog | P1 | no | — | `docs/CODE-QUALITY.md`, `agent/code-quality-github`, `agent/code-quality-video` | GitHub/video splits built merge-pending; max-file-lines ratchet over baseline |
| 29 | Autonomy remainder — Stryker/fast-check/type-aware lint (Patrik dependency picks), Renovate/CI activation on first GitHub push | 📦 Backlog | P2 | no | — | `docs/plans/autonomy.md` | Blocked on picks (#54) and push (#2) |
| 30 | Strict-plus — exact-optional mass → adopt flag; then `noUncheckedIndexedAccess` | 📦 Backlog | P2 | no | — | `docs/plans/autonomy.md` | exact-optional baseline 347 diagnostics; noUncheckedIndexedAccess baseline 13,286 |
| 31 | Sheet backlog — Sort & Filter / Data Tools, Charts (largest backlog) | 📦 Backlog | P2 | no | — | `docs/parity/sheet.md`, `docs/plans/sheet-app.md` | 19 checked / 835 open merged; 45/809 on stack |
| 32 | Slide backlog — Paragraph and remaining sections | 📦 Backlog | P2 | no | — | `docs/parity/slide.md`, `docs/plans/slide-app.md` | 23 checked / 573 open merged; 66/530 on stack |
| 33 | Image backlog — deepen partials (canvas surfaces, co-edit), flip compound clauses | 📦 Backlog | P3 | no | — | `docs/parity/photoshop.md` | 0 checked / 602 open, compound boxes unchecked by convention; slices 1–26 landed |
| 34 | 3D Model backlog — curve/volume nodes, simulation/repeat zones, image scopes | 📦 Backlog | P3 | no | — | `docs/parity/blender.md` | 0 checked / 715 open, same convention; slices 1–28 merged |
| 35 | Document backlog — §8 Mailings, §9 Review, sections | 📦 Backlog | P2 | no | — | `docs/parity/document.md` | 162 checked / 627 open merged; 192/599 on stack |
| 36 | VS Code backlog — long-tail keys, debug/testing/extensions, Light Modern + visual suite, Codicons/Seti decision | 📦 Backlog | P2 | no | — | `docs/parity/vscode.md`, `docs/plans/vscode-profile.md` | 186 checked / 467 open merged; 296/355 on stack |
| 37 | Vector backlog — Transforms/envelopes, file formats, customisation | 📦 Backlog | P2 | no | — | `docs/parity/illustrator.md`, `docs/plans/vector-transforms.md` | 372 checked / 342 open merged; 418/296 on stack |
| 38 | CAD backlog — sketch remainder, solid modelling; native-format decoders are licence decisions | 📦 Backlog | P2 | no | — | `docs/parity/fusion360.md` | 481 checked / 237 open |
| 39 | Music backlog — library residency, catalogue/acquisition, shell-level playback surviving panel close | 📦 Backlog | P2 | no | — | `docs/parity/music.md`, `docs/plans/music-app.md` | 259 checked / 229 open merged; 284/204 on stack |
| 40 | Video backlog — privacy & safety, OpenSubtitles key | 📦 Backlog | P3 | no | — | `docs/parity/video.md`, `docs/plans/video-player.md` | 254 checked / 220 open merged; 262/212 on stack |
| 41 | PCB backlog — custom design rules, placement/routing remainder | 📦 Backlog | P2 | no | — | `docs/parity/kicad.md` | 388 checked / 143 open |
| 42 | UX checklist boxes (lag phase work) | 📦 Backlog | P2 | no | — | `docs/UX-IMPROVEMENTS.md` | 27 checked / 185 open; phases through 52 merged |
| 43 | Land parity stacks serially (tip-first, union-resolve changelog/what's-new, re-home i18n keys) | 🔀 Integration | P1 | no | — | `scripts/merge-queue.ts`, `agent/document-references`, `agent/music-parity-slice34`, `agent/sheet-parity-slice8`, `agent/slide-parity-slice7`, `agent/vector-parity-slice26`, `agent/video-parity-slice25`, `agent/vscode-next10` | Document design/layout/references/arrange, music 31–34, sheet 4–8, slide 4–7, vector 23–26, video 25, vscode next7–next10, image 27 |
| 44 | Land feature branches | 🔀 Integration | P1 | no | — | `scripts/merge-queue.ts`, `agent/desktop-tiling-slice4`, `agent/zed-profile` | Desktop-tiling 2–4, zed-profile (remote-tailscale 1–5 merged) |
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
| 63 | Annie connection: how Dockflow connects to the other target, merge/publish/delete hard gates here, timezone Bratislava vs Prague, comms style; relationship to Patrik Marius still unstated | 🙋 Decisions | P1 | no | — | Annie connection (ongoing-exchange rule saved 21:48) | No workflow changes until Patrik decides |
| 64 | ensure-stack reinstalls after VM replacement: CAD kernel venv, aria2, yt-dlp (ngspice done) | 🛠️ Infra | P2 | no | — | `ops/ensure-stack.sh`, `ops/systemd/` | Manual recovery: `ops/ensure-stack.sh` |
| 65 | Backup/restore + production serving | 🛠️ Infra | P2 | no | — | `ops/ensure-stack.sh` | Backup previously declined; public GitHub push now instructed |
| 66 | Pre-commit hook inactive (`core.hooksPath=/dev/null` runtime-set; enforcement is dispatch/merge-queue/guard — do not retry) | 🛠️ Infra | P3 | no | — | `scripts/merge-queue.ts`, `scripts/worktree-guard.ts` | Known, accepted |
| 67 | Live client: Mac 127.0.0.1:5173 + tailnet Serve :8443 + Space; stack self-recovers (systemd + watchdog) | 🛠️ Infra | P1 | no | — | `ops/tunnel.sh`, `ops/systemd/`, Dockflow Live Client Space | Health flapping from parallel API restarts is known |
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
- [x] **2** Public GitHub repo `DockFlow` pushed; every commit
      pushes straight to GitHub, all merges via PRs into `dev`,
      `main`/`dev` protected (Patrik 22:55/23:03)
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
- [ ] **9** Merge-backlog lander (49 branches landed 21:56;
      land the rest serially)
- [ ] **10** Strict exact-optional slice 8 (slice 7 landed:
      347 diagnostics, zero TS2375/TS2379, baseline 395 → 347)
- [ ] **2a** Remote tab: full in-app Tailscale client managed in Dockflow,
      merged with SSH host management (`agent/remote-tailscale`) —
      per-account node, login/auth-key, Serve HTTPS, peers/ping/exit
      node/routes/DNS, peer → SSH host, share link + QR
- [ ] **2b** Desktop tiling + floating windows, both first-class
      (`agent/desktop-tiling`) — layouts, snap, keyboard move/resize/
      swap, minimize/maximize/fullscreen, alt-tab, overview,
      workspaces, tile↔float preserving geometry
- [ ] **2c** Zed theme/profile (`agent/zed-profile`) — Zed One Dark/Light
      exact hex as layer data, Zed theme JSON import
- [ ] **2d** Styling next slice (`agent/styling-rail-overflow-menu` built;
      zoom-level built merge-pending)
- [ ] **2e** UX phase 54 (53 built merge-pending `agent/ux-phase53`; 49–51 built merge-pending, 52 merged)
- [ ] **2f** Code-quality next split (github-wiki built merge-pending)
- [ ] **2g** Autonomy next slice (`docs/plans/autonomy.md`)
- [ ] **2h** Integration verify 5 (`agent/integration-verify-5`)
- [ ] **2i** Merge-backlog lander (land unmerged branches serially)
- [ ] **2j** Strict exact-optional slice 8 (slice 7 built: 347 diagnostics,
      zero TS2375/TS2379, baseline 395 → 347)
- [ ] **2k** Repository 39 — orgs i18n, last deep surface (170/6)
- [ ] **2l** Document §6 Layout (`agent/document-layout`; §5 Design built)
- [ ] **2m** Vector 24 (slice 23 built: 377/337, stroke completion)
- [ ] **2n** 3D 27 (`agent/blender-parity-slice27`; 25+26 built stacked)
- [ ] **2o** CAD 24 (21 collaboration + 22 import + 23 export built stacked:
      420/298 on stack)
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
      slices 1–6 merged (tiling/floating peers, workspaces, window
      rules + editor, sticky/show-desktop, scratchpad), slices 7 layout presets + 8 display zones + 9 focus
      policy/history + 10 modal move/resize modes + 11 stacking
      order + 12 BSP/centre-main/main-bottom layouts built
      merge-pending (stack tip slice 12)
      slice 1 merged, slices 2–3 built (per-workspace tiling memory,
      overview mini-maps, drag-swap/snap, window rules + editor),
      slice 4 running; Dockflow profile floating-window setup unified with macOS/Windows as data (custom controls, scale minimise into icon, liquid-glass)
- [ ] **13** Zed theme/profile (`agent/zed-profile` built,
      merge-pending) — Zed One Dark/Light exact hex as layer data,
      Zed theme JSON import
- [ ] **14** Repository 47 built merge-pending (41 enterprise
      routing, 42 discussion depth, 43 review threads, 44 Dependabot
      fix PR, 45 discussion comment actions, 46 review comment
      edit/delete/reactions: 171/5; remaining 5 boxes have no
      GitHub API)
- [ ] **15** Document next (§5 Design, §7 References, §8 Mailings,
      §12 Sections, §13 Styles & style sets built merge-pending)
- [ ] **15** Document next (§15 Lists built on
      `agent/document-lists` stacked on tables: 330/461; §16 Equations next;
      §5/§7/§8/§12/§13 stacks merge-pending)
- [ ] **15** Document next (§12 Sections built merge-pending:
      317/472; §13 Styles & Style Sets next)
      edit/delete/reactions, 47 comment minimize/hide: 171/5;
      remaining 5 boxes have no GitHub API)
- [ ] **15** Document next (§5 Design, §6 Layout, §7 References
      built merge-pending: 192/599 on stack)
- [ ] **16** Vector 28 (27+28 merged/built: 431/283, §18 view)
- [ ] **17** 3D 32 (29 physics + 30 rigging + 31 animation merged; §14 grease pencil next)
- [ ] **17** 3D 40 (29 physics + 30 rigging + 31 animation merged; 32 grease pencil + 33 rendering/compositor + 34 video sequencer + 35 motion tracking/masking + 36 scripting/add-ons + 37 workspaces/editors + 38 keyboard/mouse/input + 39 performance/large scenes built stacked; §22 accessibility next)
- [ ] **18** CAD 26 (21–25 merged: 481/237)
- [ ] **16** Vector 31 (28 merged, 29+30+31 built merge-pending: 458/256, §23 preferences + §24 accessibility + §25 i18n)
- [ ] **16** Vector 33 (28 merged, 29+30+31+32+33 built merge-pending: 468/246, §23 preferences + §24 accessibility + §25 i18n + §26 formats + §27 core engine)
- [ ] **17** 3D 29 (25–28 merged, geometry nodes + particles/world)
- [ ] **18** CAD 33 built merge-pending (553/165, §6 form sculpting;
      stacked on slice 32 §5 surface, slice 31 draft/combine below)
- [ ] **18** CAD 26 (21–25 merged: 481/237)
- [ ] **19** PCB 37 (36 merged: 400/131, design-rule settings)
- [ ] **19** PCB 44 (43 built stacked: 438/93, schematic clipboard)
- [ ] **20** Music 34 (31–33 built stacked: 281/207, free sources
      live-verified)
- [ ] **21** Video 32 (29+30+31 merged: 306/168, home/storage + menus + effects)
- [ ] **21** Video 40 (39 merged: 378/96, §4 audio codecs & tracks; chapters depth §14 built: 382/92)
- [ ] **22** Image 31 (30 built stacked, §45 selection & masking,
      368 image tools; compound boxes 0/652 by convention)
- [ ] **20** Music 43 (42 built stacked: 347/141, radio depth)
- [ ] **21** Video 29 (25–28 merged: 289/185, privacy/performance/hard-limits/server-pipeline)
- [ ] **22** Image 28 (27 merged, §42 interactive surfaces,
      351 image tools; compound boxes 0/616 by convention)
- [ ] **22** Image 38 (37 built stacked, §52 history/undo/snapshots,
      403 image tools; compound boxes 0/736 by convention)
- [ ] **23** VS Code next9 (next7+next8 built stacked: 272/379,
      colour keys + commands batch 2)
- [ ] **24** Sheet 12 (slice 11 built: 112/742, Home formatting)
- [ ] **24** Sheet 18 (slice 17 built stacked: 167/687, Page Layout Themes)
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
- [ ] **30** Strict-plus: exact-optional mass → adopt flag; then
      `noUncheckedIndexedAccess` baseline 13,286
- [ ] **31** Sheet 112/742 — largest
- [ ] **31** Sheet 167/687 — largest
      backlog; Sort & Filter / Data Tools, Charts
- [ ] **32** Slide 23/573 merged (52/544 on stack) — Paragraph and
      remaining sections
- [ ] **33** Image 0/652 — compound boxes unchecked by convention,
      slices 1–30 built; deepen partials (live glyph shaping,
      presence transport, learned matting), flip compound clauses
- [ ] **33** Image 0/736 — compound boxes unchecked by convention,
      slices 1–37 built; deepen partials (live glyph shaping,
      presence transport, learned matting, blend-if wiring), flip clauses
- [ ] **34** 3D Model 0/715 — same convention, slices 1–31 built/merged;
- [ ] **33** Image 0/616 — compound boxes unchecked by convention,
      slices 1–27 landed; deepen partials (live glyph shaping,
      presence transport), flip compound clauses
- [ ] **34** 3D Model 0/715 — same convention, slices 1–39 built/merged;
      curve/volume nodes, simulation/repeat zones, image scopes
- [ ] **35** Document 319/470 on §13 branch (304/485 on main) — §14
      Tables next after merge queue
- [ ] **35** Document 304/485 merged (317/472 on stack) — §13
      Styles, §14 Tables, §15 Lists
- [ ] **36** VS Code 186/467 merged (272/379 on stack) — long-tail
      keys, debug/testing/extensions, Light Modern + visual suite,
      Codicons/Seti decision
- [ ] **37** Vector 431/283 — file formats, customisation,
      effects raster gallery, perspective draw/handles
- [ ] **38** CAD 481/237 — sketch remainder, solid modelling;
      native-format decoders are licence decisions
- [ ] **39** Music 259/229 merged (281/207 on stack) — library
      residency, catalogue/acquisition, shell-level playback
      surviving panel close
- [ ] **40** Video 306/168 — §32 and-more, §35 encoding matrix; OpenSubtitles key
- [ ] **40** Video 382/92 — §1 open sources / §32 remainder (AI subs, clip editor) next, §2 image-sequence/archive + §3 HDR-metadata/MVC/alpha + §4 seamless-switch/external-audio transports; OpenSubtitles key
- [ ] **41** PCB 400/131 — placement/routing
- [ ] **40** Video 289/185 — §32 and-more, menus, effects; OpenSubtitles key
- [ ] **41** PCB 438/93 — routing/canvas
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
- [ ] **88** Multipackage workspace: plan prep done
      (`docs/plans/multipackage-workspace.md` — Bun workspaces +
      catalogs, coarse apps/engines, source-first, strangler
      migration on dev); decisions D1–D8 pending Patrik, no
      migration implemented yet

## 🛠️ Infra

- [ ] **64** ensure-stack reinstalls after VM replacement: CAD kernel venv,
      aria2, yt-dlp (ngspice done)
- [ ] **65** Backup/restore + production serving (backup previously
      declined; public GitHub push now instructed)
- [ ] **66** Pre-commit hook inactive (`core.hooksPath=/dev/null` runtime-set;
      enforcement is dispatch/merge-queue/guard — do not retry)
- [x] **88** Dev branch + protection (Patrik 22:43): `dev` created
      from `main`, GitHub-protected (PR-merge only, no direct/force
      push, no deletion, admins included); worktrees branch off `dev`
      and merge into `dev`; `main` is release/promotion only
      (PR dev -> main). CI `Verify` not a required check yet (red)
- [ ] **67** Live client: Mac 127.0.0.1:5173 + tailnet Serve :8443 +
      Space; stack self-recovers (systemd + watchdog); health
      flapping from parallel API restarts is known

- [ ] **89** Anyone audit (`docs/ANYONE-AUDIT.md`, 2026-12-27):
      generalise Percy bridge to configurable assistant + real
      owner/admin/member roles (first-registered-user rule today);
      per-user workspace roots/data dirs/SSH identity/MCP tokens
      (shared cwd + `data/` today); parameterise ops/systemd/
      tunnel/tool paths (no `/home/hatch`, no `patrik-mac`);
      deployment origin setup (auth defaults assume 127.0.0.1:5173);
      account locale/region/timezone settings; generic fixtures.
      Obvious defaults fixed in the audit slice.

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
