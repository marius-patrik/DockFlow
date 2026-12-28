# TODO — Dockflow canonical todo list

Patrik's rules (2026-12-27 21:46; table format 22:07–22:09): this file is the single canonical todo list. When Patrik asks for the todo list, the answer is this file, complete — absolutely everything, no abbreviated sample. Every slice/agent completion, merge, new request and decision updates this file in the same change (see `.agents/AGENTS.md`). Lives at `.agents/TODO.md`; root `PLAN.md` is a symlink to it.

**Format:** one table for everything. **Priority:** P0 critical/blocking now, P1 high, P2 normal, P3 later/deferred, — done. **Active:** yes/no. **Branch:** branch/worktree carrying the item, or —. Numbers are stable and globally unique; moving a row changes position, never number; completed numbers are never reused; new rows take the next unused number. Row order is priority order. Parity counts are checked/open from the checklists, labelled merged vs built stack.

Reconciled 2026-12-28 01:30 CET against origin/dev `34886e30`: union-merge duplication removed, colliding numbers renumbered to fresh numbers, open PRs/decisions folded in.

GitHub issues: every non-Done item has an issue (#199–#359, 161 unique items from 293 non-Done rows; duplicates in this file share one issue), labelled `backlog` + `section/*` + `priority/*`; issue number linked in each row Status/counts.

| # | Item | Section | Priority | Active | Branch | Related artefacts | Status/counts |
|---|---|---|---|---|---|---|---|
| 2 | GitHub: public `DockFlow` pushed, every commit to GitHub, all merges via PRs, dev integration / main promotion | 🚨 Urgent | P0 | yes | flip/push agent | `.github/workflows/ci.yml`, `scripts/secret-scan.ts` | Public repo live, dev protected + direct-push rejection verified; flipping live checkout to dev + pushing all branches running; CI Verify red · Issue #199 |
| 88 | Shell compact polish + account-menu icons (huge icons screenshot 23:12), layouts.save 409 recovery, animateOnHover DOM leak, icon sizes max three shared tokens | 🚨 Urgent | P0 | yes | `agent/icon-size-tokens` | `docs/plans/icon-size-tokens.md`, `tests/unit/icon-size-tokens.test.ts` | Three tokens enforced (sm/base/lg, adjustable); screenshot-verified (welcome/shell: 37 base + 12 small icons, no errors); account-menu compact merged `22a27e01` · Issue #200 |
| 145 | Live checkout on latest dev + client verified (health, headless, perf-tabs) | 🚨 Urgent | P0 | yes | — | `~/workspace/projects/dockflow` | Live dev dirty/behind origin/dev 34886e30; health green 01:30 · Issue #201 |
| 103 | CI green, then required status checks on dev/main; report first CI result | 🚨 Urgent | P1 | yes | CI agent | `.github/workflows/ci.yml` | Lint red fixed 2026-12-28: biome errors 3146→0 (45 parse-corrupt files repaired, branch agent/lint-red-fix); Verify/typecheck/ratchets still red, required checks after those · Issue #202 |
| 9 | Merge lander + branch/worktree cleanup | 🎯 Priority | P0 | yes | `agent/land-parallel-batches2` | `scripts/land-all.ts`, `scripts/cleanup-branches.ts` | Parallel union pre-merge batches (`bun run land --batches 8`): size-balanced batch branches pre-merge tips concurrently, serial PR land per batch; direct push (VM gh authenticated); landing in progress 2026-12-28 · Issue #203 |
| 127 | Merge-backlog lander — land remaining branches serially | 🎯 Priority | P0 | yes | merge-queue / lander agent | `scripts/merge-queue.ts` | 49 branches landed 21:56; rest land tip-first once main clean · Issue #204 |
| 4 | Styling next slice | 🎯 Priority | P1 | yes | styling slice agent | `docs/STYLING-ENGINE.md`, `agent/styling-rail-overflow-menu` | ~239 checked / 36 open; shell-compact + rail-overflow/zoom built merge-pending (#88); window-controls+tooltip polish built `agent/window-controls-tooltip` · Issue #205 |
| 5 | UX phase 54 | 🎯 Priority | P1 | yes | UX slice agent | `docs/UX-IMPROVEMENTS.md`, `docs/plans/ux-phase52.md` | 52 merged; 53 + earlier phases built merge-pending; boxes ~25–27/185 · Issue #206 |
| 6 | Code-quality next split | 🎯 Priority | P1 | yes | code-quality slice agent | `docs/CODE-QUALITY.md`, `agent/code-quality-github`, `agent/code-quality-video` | GitHub + video splits built merge-pending; browser-engine + theme splits merged · Issue #207 |
| 8 | Integration verify 7 | 🎯 Priority | P1 | yes | `agent/integration-verify-5` stack | `scripts/verify.ts`, `docs/plans/autonomy.md` | Verify 6 merged `34234fa0` (74 pass/18 fail/3 skip); verify 7 running · Issue #208 |
| 9 | Automatic branch cleanup/landing/sync — never pile up again | 🎯 Priority | P0 | yes | `agent/branch-hygiene-auto` | `scripts/branch-hygiene.ts`, `.github/workflows/branch-hygiene.yml`, `ops/systemd/dockflow-branch-hygiene.timer` | Every 30 min GitHub workflow + VM timer: sync local<->remote, delete merged/ancestor/duplicate + clean worktrees, draft-PR orphan tips, auto-merge ready PRs into dev (hold label opts out); ready-for-review is the only manual signal · Issue #209 |
| 9 | Merge lander + branch/worktree cleanup | 🎯 Priority | P0 | yes | `agent/land-parallel-batches2` | `scripts/land-all.ts`, `scripts/cleanup-branches.ts` | Parallel union pre-merge batches (`bun run land --batches 8`): size-balanced batch branches pre-merge tips concurrently, serial PR land per batch; direct push (VM gh authenticated); landing in progress 2026-12-28 · Issue #203 |
| 9 | Merge lander + branch/worktree cleanup | 🎯 Priority | P0 | yes | merge-queue / lander agent | `scripts/merge-queue.ts` | 341 branches: 259 merged (deleting), 82 unmerged stacks; 299 worktrees; cleanup running · Issue #203 |
| 7 | Autonomy next slice | 🎯 Priority | P2 | yes | autonomy slice agent | `docs/plans/autonomy.md`, `scripts/secret-scan.ts` | Visual regression, import boundaries, nested AGENTS, secret-scan gate merged; remaining items are Patrik dependency picks · Issue #210 |
| 10 | Strict exact-optional slice 9 | 🎯 Priority | P2 | yes | strict slice agent | `docs/plans/autonomy.md` | Slice 8 built merge-pending (server chunk 186→0); baseline 347 pending quiet measurement · Issue #211 |
| 11 | Remote tab: full in-app Tailscale client managed in Dockflow, merged with SSH host management | ✨ Active | P1 | yes | Remote slice agent | `docs/plans/remote-tailscale.md`, ADR-0032 `docs/adr/0032-managed-tailscaled-remote-tab.md`, `src/panels/RemotePanel.tsx` | Slices 1–5 merged (managed per-account tailscaled, login/auth-key, Serve/Funnel, peers/ping/exit node/routes/DNS, taildrop, netcheck/whois, account switching, tailnet lock, health/certs); live login/serve verification needs Patrik's auth · Issue #212 |
| 12 | Desktop tiling + floating windows, both first-class | ✨ Active | P1 | yes | `agent/desktop-tiling-slice4` stack | `docs/plans/desktop-tiling.md` | Slice 1 merged; 2–4 built (per-workspace tiling memory, overview mini-maps, drag-swap/snap, window rules + editor, workspace management), merge-pending · Issue #213 |
| 97 | Login flow production polish — confirm password, strength meter, 2FA (TOTP/passkey) plan | ✨ Active | P1 | yes | login agent | Better Auth, zxcvbn | Built `agent/login-polish` `f521fd38`: confirm password, zxcvbn meter, TOTP sign-in + enrollment; passkey plan/merge pending · Issue #214 |
| 98 | Remove special-case Percy implementation — app is for anyone | ✨ Active | P1 | yes | `agent/assistant-generalise` | Chat/bridge/owner-only surfaces | Built `agent/assistant-generalise` `f6b6b8d1`: assistant kind/router, configurable name/bridge/owner; merge-pending PR into dev · Issue #215 |
| 99 | Audit: places app is not designed for anyone (hardcoded Patrik/Percy/Mac/tailnet/account/paths, single-user) | ✨ Active | P1 | yes | `agent/anyone-audit` | Audit doc + PLAN queue | Audit done `682aecef`; programme is #102 · Issue #216 |
| 100 | Setup modal + panel menu + Settings menu/shortcut chips redesign; Setup readability fix (unreadable 23:13) | ✨ Active | P1 | yes | `agent/setup-panel-redesign`, `agent/settings-menu-chips` | Screenshots in pwtest | Built merge-pending; readability + cut-outer-card fix is #107 · Issue #217 |
| 101 | Host setup Mac (not running) + desktop autostart/continuous dev update; proper update feature + dev version switching replaces scaffold | ✨ Active | P1 | yes | `agent/host-update-autostart` | `ops/host/`, `docs/plans/update-and-version-switching.md` | Scaffold built; plan slices 1–4, D1–D3 pending · Issue #218 |
| 107 | Setup: cut outer card entirely, flat spacious list, much less text together | ✨ Active | P1 | yes | Setup simplify agent | #100 | Patrik 23:14–23:15: ugly nested card, unreadable, too much text; screenshot verify · Issue #219 |
| 114 | Database design research integrated — plan, audit, slice 1 indexes/pool/db-audit | ✨ Active | P1 | yes | `agent/database-design-integration` | `docs/plans/database-design.md`, `scripts/db-audit.ts` | 46 tables audited; slice 1 built merge-pending, db:push + API restart on merge · Issue #220 |
| 124 | Context menu: clipboard at root all profiles; Windows/macOS/VS Code native menu replication | ✨ Active | P1 | yes | `agent/context-menu-profiles` | `.agents/notes/plans/context-menu-profiles.md`, `profiles/{windows,macos,vscode}/context-menu.json` | Built merge-pending via PR into dev; unit 16/16; hard-reload after merge · Issue #221 |
| 128 | Swap all JSON files to YAML (repo config/data) | ✨ Active | P1 | yes | `agent/yaml-swap` | `.agents/notes/plans/yaml-swap.md`, `profiles/*.yaml`, `settings.yaml` | 67/75 converted round-trip verified; 8 tool-mandated JSON remain (package/tsconfig/biome/components/renovate/knip/Tauri×2); merge-pending PR into dev · Issue #222 |
| 129 | DB audit vs database-design research — gaps/risks/counts, fix sequence | ✨ Active | P1 | yes | `agent/db-audit` | `docs/DB-AUDIT.md` | 46 tables, 0 migrations/RLS/workspace/audit; P0 push-only + no backup, app-only isolation · Issue #223 |
| 130 | Database parity — PostgreSQL/Drizzle checklist vs 2026-12-27 research (workspaces/nodes/RLS, migrations, search, blobs, audit/outbox, backup, DB tests) | ✨ Active | P1 | yes | `agent/database-parity-checklist` | `docs/parity/database.md` | 31 checked / 160 open (191); checklist built merge-pending, implementation slices next · Issue #224 |
| 131 | Layout edit mode: sidebar always editable (hidden/collapsed/zen), tab bar draggable + inspector, generated forms for all settings/theme vars, chevrons placeable, drag everything | ✨ Active | P1 | yes | `agent/layout-edit-everything` | `docs/plans/layout-edit-everything.md` | Built, headless verifying; merge via PR into dev · Issue #225 |
| 132 | Merge Document and Code tabs into one Document app | ✨ Active | P1 | yes | `agent/document-code-merge` | `.agents/notes/plans/document-code-merge.md` | Built merge-pending: code mode in Document, legacy editor tab/pin/start migrate, per-file code tabs unchanged · Issue #226 |
| 13 | Zed theme/profile — Zed One Dark/Light exact hex as layer data, Zed theme JSON import | ✨ Active | P2 | yes | `agent/zed-profile` | `agent/zed-profile` (plan + `.data/resourcepacks/zed/` on branch) | Built, merge-pending · Issue #227 |
| 15 | Document next | ✨ Active | P2 | yes | Document slice agent | `docs/parity/document.md`, `agent/document-parity-slice18`, `agent/document-equations`, `agent/document-lists` | §18 Printing built on agent/document-parity-slice18 stacked on §17 Accessibility (336/453 on branch); §15 Lists (330) parallel merge-pending; next §19 Keyboard Shortcuts · Issue #228 |
| 12 | Desktop tiling + floating windows, both first-class | ✨ Active | P1 | yes | tiling stack agent | `docs/plans/desktop-tiling.md` | Slices 1–6 merged; 7–12 built merge-pending; slice 13 next · Issue #213 |
| 13 | Zed theme/profile — Zed One Dark/Light exact hex as layer data, Zed theme JSON import | ✨ Active | P2 | yes | `agent/zed-profile` | `agent/zed-profile` (plan + `profiles/zed/` on branch) | Built, merge-pending · Issue #227 |
| 14 | Repository 48 | ✨ Active | P3 | yes | Repository slice agent | `docs/parity/github.md`, `docs/plans/github-client.md`, `docs/plans/github-i18n.md` | 171 checked / 5 open; 47 built merge-pending, 48 respawn needed · Issue #229 |
| 15 | Document next | ✨ Active | P2 | yes | Document slice agent | `docs/parity/document.md`, `agent/document-design`, `agent/document-layout`, `agent/document-references`, `agent/document-arrange`, `agent/annie-document-content-controls` | 320 checked / 469 open built; Design/References/Mailings/Sections merge-pending; §11 content controls built, box 720 live verification remains · Issue #228 |
| 16 | Vector 34 | ✨ Active | P2 | yes | Vector slice agent | `docs/parity/illustrator.md`, `docs/plans/vector-patterns.md`, `docs/plans/vector-transforms.md`, `docs/plans/vector-type.md` | 468 checked / 246 open (slice 33 merged); 34 running · Issue #230 |
| 15 | Document next | ✨ Active | P2 | yes | Document slice agent | `docs/parity/document.md`, `agent/document-design`, `agent/document-layout`, `agent/document-references`, `agent/document-arrange` | 317 checked / 472 open built; Design/References/Mailings/Sections merge-pending · Issue #228 |
| 16 | Vector 35 | ✨ Active | P2 | yes | `agent/annie-vector-print-slice35` | `docs/parity/illustrator.md`, `docs/plans/vector-print.md` | 477 checked / 237 open on slice-35 branch (slice 33 merged, 34 running elsewhere — rebase counts after 34); 35 built merge-pending · Issue #231 |
| 15 | Document next | ✨ Active | P2 | yes | Document slice agent | `docs/parity/document.md`, `agent/document-parity-slice18`, `agent/document-equations`, `agent/document-lists` | §18 Printing built on agent/document-parity-slice18 stacked on §17 Accessibility (336/453 on branch); §15 Lists (330) parallel merge-pending; next §19 Keyboard Shortcuts · Issue #228 |
| 16 | Vector 34 | ✨ Active | P2 | yes | Vector slice agent | `docs/parity/illustrator.md`, `docs/plans/vector-patterns.md`, `docs/plans/vector-transforms.md`, `docs/plans/vector-type.md` | 468 checked / 246 open (slice 33 merged); 34 running · Issue #230 |
| 16 | Vector 36 | ✨ Active | P2 | yes | `agent/vector-parity-slice36` | `docs/parity/illustrator.md`, `docs/plans/vector-web-depth.md` | 487 checked / 227 open after slice 36 §22 web/export completion; PR merge-pending · Issue #232 |
| 15 | Document next | ✨ Active | P2 | yes | Document slice agent | `docs/parity/document.md`, `agent/document-parity-slice18`, `agent/document-equations`, `agent/document-lists` | §18 Printing built on agent/document-parity-slice18 stacked on §17 Accessibility (336/453 on branch); §15 Lists (330) parallel merge-pending; next §19 Keyboard Shortcuts · Issue #228 |
| 16 | Vector 34 | ✨ Active | P2 | yes | Vector slice agent | `docs/parity/illustrator.md`, `docs/plans/vector-patterns.md`, `docs/plans/vector-transforms.md`, `docs/plans/vector-type.md` | 468 checked / 246 open (slice 33 merged); 34 running · Issue #230 |
| 16 | Vector 35 | ✨ Active | P2 | yes | `agent/annie-vector-print-slice35` | `docs/parity/illustrator.md`, `docs/plans/vector-print.md` | 483 checked / 231 open after slice 35 union-merge (track-a-features); 34 running elsewhere · Issue #231 |
| 17 | 3D 36 | ✨ Active | P3 | yes | `agent/annie-3d-36-grease-pencil` | `docs/parity/blender.md`, `docs/plans/blender-grease-pencil.md` | Compound 0/715; slices 32–35 built merge-pending, 36 Grease Pencil core (§14) built, PR pending · Issue #233 |
| 15 | Document next | ✨ Active | P2 | yes | Document slice agent | `docs/parity/document.md`, `agent/document-design`, `agent/document-layout`, `agent/document-references`, `agent/document-arrange` | 317 checked / 472 open built; Design/References/Mailings/Sections merge-pending · Issue #228 |
| 16 | Vector 35 | ✨ Active | P2 | yes | `agent/annie-vector-print-slice35` | `docs/parity/illustrator.md`, `docs/plans/vector-print.md` | 477 checked / 237 open on slice-35 branch (slice 33 merged, 34 running elsewhere — rebase counts after 34); 35 built merge-pending · Issue #231 |
| 17 | 3D 35 | ✨ Active | P3 | yes | 3D slice agent | `docs/parity/blender.md`, `docs/plans/blender-geometry-nodes.md`, `docs/plans/blender-particles.md` | Compound 0/715; slices 32–34 built merge-pending, 35 running · Issue #234 |
| 17 | 3D 36 | ✨ Active | P3 | yes | `agent/annie-3d-36-grease-pencil` | `docs/parity/blender.md`, `docs/plans/blender-grease-pencil.md` | Compound 0/715; slices 32–35 built merge-pending, 36 Grease Pencil core (§14) built, PR pending · Issue #233 |
| 18 | CAD 35 | ✨ Active | P2 | yes | CAD slice agent | `docs/parity/fusion360.md`, `docs/plans/cad-viewport.md`, `docs/plans/cad-sketch-geometry.md`, `docs/plans/cad-export.md` | 619 checked / 130 open; slice 35 viewport interaction in PR · Issue #235 |
| 18 | CAD bodies (§4) | ✨ Active | P2 | yes | `agent/annie-cad-33-bodies` | `docs/parity/fusion360.md`, `docs/plans/cad-bodies.md` | 615 checked / 134 open on branch; §4 bodies/components 8 boxes, PR into dev pending, live check pending · Issue #236 |
| 18 | CAD 31 | ✨ Active | P2 | yes | CAD slice agent | `docs/parity/fusion360.md`, `docs/plans/cad-viewport.md`, `docs/plans/cad-sketch-geometry.md`, `docs/plans/cad-export.md` | 528 checked / 190 open; slice 30 merged, 31 next · Issue #237 |
| 19 | PCB 41 | ✨ Active | P2 | yes | PCB slice agent | `docs/parity/kicad.md`, `docs/plans/kicad-board-setup.md`, `docs/plans/kicad-annotation-erc.md`, `docs/plans/kicad-view3d-models.md` | 428 checked / 103 open built; 37–40 merge-pending, 41 (§6 3D models) PR into dev · Issue #238 |
| 18 | CAD 35 | ✨ Active | P2 | yes | CAD slice agent | `docs/parity/fusion360.md`, `docs/plans/cad-viewport.md`, `docs/plans/cad-sketch-geometry.md`, `docs/plans/cad-export.md` | 619 checked / 130 open; slice 35 viewport interaction in PR · Issue #235 |
| 18 | CAD 31 | ✨ Active | P2 | yes | CAD slice agent | `docs/parity/fusion360.md`, `docs/plans/cad-viewport.md`, `docs/plans/cad-sketch-geometry.md`, `docs/plans/cad-export.md` | 528 checked / 190 open; slice 30 merged, 31 next · Issue #237 |
| 19 | PCB 44 | ✨ Active | P2 | yes | `agent/pcb-parity-slice44` | `docs/parity/kicad.md`, `docs/plans/kicad-board-canvas.md` | 450 checked / 81 open built; slice 44 (§5 canvas/navigation gestures, flip, layer keys, visibility) PR into dev · Issue #239 |
| 18 | CAD 31 | ✨ Active | P2 | yes | CAD slice agent | `docs/parity/fusion360.md`, `docs/plans/cad-viewport.md`, `docs/plans/cad-sketch-geometry.md`, `docs/plans/cad-export.md` | 535 checked / 183 open on slice 32 branch (528/190 on dev); slice 30 merged, 31 next, 32 surfaces built merge-pending · Issue #237 |
| 19 | PCB 41 | ✨ Active | P2 | yes | PCB slice agent | `docs/parity/kicad.md`, `docs/plans/kicad-board-setup.md`, `docs/plans/kicad-annotation-erc.md`, `docs/plans/kicad-view3d-models.md` | 428 checked / 103 open built; 37–40 merge-pending, 41 (§6 3D models) PR into dev · Issue #238 |
| 18 | CAD 35 | ✨ Active | P2 | yes | CAD slice agent | `docs/parity/fusion360.md`, `docs/plans/cad-viewport.md`, `docs/plans/cad-sketch-geometry.md`, `docs/plans/cad-export.md` | 619 checked / 130 open; slice 35 viewport interaction in PR · Issue #235 |
| 19 | PCB 40 | ✨ Active | P2 | yes | PCB slice agent | `docs/parity/kicad.md`, `docs/plans/kicad-board-setup.md`, `docs/plans/kicad-annotation-erc.md` | 421 checked / 110 open built; 37–39 merge-pending, 40 running · Issue #240 |
| 20 | Music 45 | ✨ Active | P2 | yes | agent/music-parity-slice45 | `docs/parity/music.md`, `docs/plans/music-acquisition.md` | 364 checked / 128 open built (slice 45 acquisition depth, stacked on 44/PR #134) · Issue #241 |
| 21 | Video 34 | ✨ Active | P2 | yes | Video slice agent | `docs/parity/video.md`, `docs/plans/video-hotkeys.md`, `docs/plans/video-player.md` | 315 checked / 159 open built; 32–33 merge-pending, 34 running · Issue #242 |
| 23 | VS Code next25 | ✨ Active | P2 | yes | VS Code slice agent | `docs/parity/vscode.md`, `docs/plans/vscode-profile.md`, `agent/vscode-next25` | 431 checked / 252 open; next25 §6 tab label path disambiguation on `agent/vscode-next25` stacked on next24 PR #146, PR into dev · Issue #243 |
| 22 | Image 35 | ✨ Active | P3 | yes | `agent/annie-image-35-generators` | `docs/parity/photoshop.md`, `docs/plans/image-generators.md` | Compound 0/688; slices 31–34 merge-pending/running elsewhere, 35 generators+asset export (§1) in PR · Issue #244 |
| 152 | Image 38 filters verification §53 | ✨ Active | P3 | yes | `agent/image-parity-slice38` | `.agents/notes/parity/photoshop.md`, `.agents/notes/plans/image-filters-verification.md` | 12/12 probes, unit 10/10; compound 0 checked / 748 open; PR into dev · Issue #245 |
| 22 | Image 38 | ✨ Active | P3 | yes | `agent/annie-image-38-export-extras` | `docs/parity/photoshop.md`, `docs/plans/image-export-extras.md` | Compound boxes unchecked by convention; slices 32–37 (§47–§52) + generators landed on dev, 38 export extras (§1 LUT/package/paths) in PR · Issue #246 |
| 23 | VS Code next17 | ✨ Active | P2 | yes | VS Code slice agent | `docs/parity/vscode.md`, `docs/plans/vscode-profile.md`, `agent/vscode-next10` | 345 checked / 306 open built; next7–16 merge-pending, next17 running · Issue #247 |
| 23 | VS Code next | ✨ Active | P2 | yes | `agent/annie2-vscode-blame-i18n` | `docs/parity/vscode.md`, `docs/plans/vscode-blame-exact-key-i18n.md`, `agent/annie2-vscode-git-blame` (stacked on next20) | 405 checked / 270 open on dev; blame exact key `git.blame.editorDecoration.enabled` + EN/CS/SK age built 2026-12-28, PR pending; §6 tab context menu owned by `agent/annie-vscode-tab-context-menu` · Issue #248 |
| 23 | VS Code next | ✨ Active | P2 | yes | `agent/annie2-vscode-blame-i18n` | `docs/parity/vscode.md`, `docs/plans/vscode-blame-exact-key-i18n.md`, `agent/annie2-vscode-git-blame` (stacked on next20) | 405 checked / 270 open on dev; blame exact key `git.blame.editorDecoration.enabled` + EN/CS/SK age built 2026-12-28, PR pending; §6 tab context menu owned by `agent/annie-vscode-tab-context-menu` · Issue #248 |
| 22 | Image 35 | ✨ Active | P3 | yes | `agent/annie-image-35-generators` | `docs/parity/photoshop.md`, `docs/plans/image-generators.md` | Compound 0/688; slices 31–34 merge-pending/running elsewhere, 35 generators+asset export (§1) in PR · Issue #244 |
| 24 | Sheet 14 | ✨ Active | P2 | yes | Sheet slice agent | `docs/parity/sheet.md`, `docs/plans/sheet-app.md` | 126 checked / 728 open built; 12–13 merge-pending, 14 running · Issue #249 |
| 25 | Slide 22 | ✨ Active | P2 | yes | `agent/slide-parity-slice22` | `.agents/notes/parity/slide.md`, `.agents/notes/plans/slide-masters.md` | §12 Layouts/Masters/Themes built merge-pending; 266 checked / 330 open; next §13 Shapes/Geometry/Fills/Effects · Issue #250 |
| 92 | App version display (Settings, Dockflow title, VS Code status) | ✨ Active | P2 | yes | `agent/app-version-display` | `package.json` 0.1.0 | Built merge-pending into dev via PR · Issue #251 |
| 93 | Dockflow floating windows = macOS/Windows setup (custom controls, scale minimise, liquid glass) | ✨ Active | P2 | yes | `agent/dockflow-floating-windows` | `c39e6d8d` | Built merge-pending; reconcile titlebar visibility with #92 · Issue #252 |
| 109 | museic verify on iPhone (background/lock/swipe) + free-team signing expiry renewal | ✨ Active | P2 | no | — | `~/workspace/projects/museic`, #78 | Installed v0.1.0; behaviour unverified; 7-day expiry · Issue #253 |
| 133 | Location selector icon right of label + position setting (Annie relay) | ✨ Active | P2 | yes | `agent/selection-icon-position` | `00673e93`, `general.locationSwitcherIconPosition` | Built merge-pending; default right, left setting · Issue #254 |
| 150 | Passkeys enable (PASSKEY_RP_ID/PASSKEY_ORIGIN env, enrol, verify ceremony) | ✨ Active | P2 | yes | `agent/passkey-plan` | Better Auth passkey | Implemented env-gated off; enable on ts.net origin after landing · Issue #255 |
| 14 | Repository 48 | ✨ Active | P3 | yes | Repository slice agent | `docs/parity/github.md`, `docs/plans/github-client.md`, `docs/plans/github-i18n.md` | 171 checked / 5 open; 47 built merge-pending, 48 respawn needed · Issue #229 |
| 17 | 3D 35 | ✨ Active | P3 | yes | 3D slice agent | `docs/parity/blender.md`, `docs/plans/blender-geometry-nodes.md`, `docs/plans/blender-particles.md` | Compound 0/715; slices 32–34 built merge-pending, 35 running · Issue #234 |
| 22 | Image 34 | ✨ Active | P3 | yes | Image slice agent | `docs/parity/photoshop.md`, `docs/plans/image-prepress.md`, `docs/plans/image-detail-verification.md` | Compound 0/688; slices 31–33 built merge-pending, 34 running · Issue #256 |
| 23 | VS Code next17 | ✨ Active | P2 | yes | VS Code slice agent | `docs/parity/vscode.md`, `docs/plans/vscode-profile.md`, `agent/vscode-next10` | 345 checked / 306 open built; next7–16 merge-pending, next17 running · Issue #247 |
| 24 | Sheet 14 | ✨ Active | P2 | yes | Sheet slice agent | `docs/parity/sheet.md`, `docs/plans/sheet-app.md` | 126 checked / 728 open built; 12–13 merge-pending, 14 running; cell-styles branch `agent/annie-sheet-cell-styles` +4 Home Styles boxes (130/724 built, 116/738 on dev) · Issue #249 |
| 24 | Sheet 14 | ✨ Active | P2 | yes | Sheet slice agent | `docs/parity/sheet.md`, `docs/plans/sheet-app.md` | 130 checked / 724 open built; 12–13 merge-pending, 14 running, 15 cell styles (agent/annie-sheet-cell-styles) · Issue #249 |
| 25 | Slide 12 | ✨ Active | P2 | yes | Slide slice agent | `docs/parity/slide.md`, `docs/plans/slide-app.md` | 110 checked / 487 open built; 4–11 need port onto split SlidePanel, 12 running · Issue #257 |
| 26 | Styling engine — rail overflow, zoom, region density, remaining customisation depth | 📦 Backlog | P1 | no | — | `docs/STYLING-ENGINE.md` | 239 checked / 7 open · Issue #258 |
Parity merged main measured 2,298 checked / 5,012 open.
Last reorganised: 2026-12-27 22:09 CET.

| # | Item | Section | Priority | Active | Branch | Related artefacts | Status/counts |
|---|---|---|---|---|---|---|---|
| 1 | Client blank-screen fix — fused imports/JSX on main (PinnedApps, ShellLayout, App, i18n) + API crash-loop (duplicate exports in `src/server/chat.ts`) | 🚨 Urgent | P0 | yes | urgent fix agent | `src/components/PinnedApps.tsx`, `src/server/chat.ts` | i18n root cause fixed, health green 21:58; verify headless root non-empty after current merge settles, hard-reload · Issue #259 |
| 2 | Push to new public GitHub repo `DockFlow` on Patrik's account (secret scan first, CI activates on push) | 🚨 Urgent | P0 | yes | urgent fix/push agent | `.github/workflows/ci.yml`, `scripts/secret-scan.ts` | Secret-scan history sweep clean (0 findings); push instructed 21:43, running · Issue #260 |
| 3 | This TODO list canonicalisation + table format | 🚨 Urgent | P1 | yes | `agent/todo-table-priority` | `TODO.md`, `.agents/AGENTS.md` | Table + shared Priority/Active/Branch/Artefacts columns, 22:07–22:09 · Issue #261 |
| 4 | Styling next slice | 🎯 Priority | P1 | yes | styling slice agent | `docs/STYLING-ENGINE.md`, `agent/styling-rail-overflow-menu` | Minimize/genie merged 21:57, 238 checked / 37 open; rail-overflow-menu + region-density built merge-pending · Issue #205 |
| 5 | UX phase 54 | 🎯 Priority | P1 | yes | UX slice agent | `docs/UX-IMPROVEMENTS.md`, `docs/plans/ux-phase52.md` | 52 merged; 47–51 + 53 built merge-pending · Issue #206 |
| 6 | Code-quality next split | 🎯 Priority | P1 | yes | code-quality slice agent | `docs/CODE-QUALITY.md`, `agent/code-quality-github`, `agent/code-quality-video` | GitHub + video splits built merge-pending; browser-engine + theme splits merged · Issue #207 |
| 7 | Autonomy next slice | 🎯 Priority | P2 | yes | autonomy slice agent | `docs/plans/autonomy.md`, `scripts/secret-scan.ts` | Visual regression, import boundaries, nested AGENTS, secret-scan gate merged; remaining items are Patrik dependency picks · Issue #210 |
| 8 | Integration verify 6 | 🎯 Priority | P1 | yes | `agent/integration-verify-5` stack | `scripts/verify.ts`, `docs/plans/autonomy.md` | Verify 5 built: 71 pass / 6 fail, 59 syntax fusions repaired, ratchets shrunk; merge priority · Issue #262 |
| 9 | Merge-backlog lander — land remaining branches serially | 🎯 Priority | P0 | yes | merge-queue / lander agent | `scripts/merge-queue.ts` | 49 branches landed 21:56; rest land tip-first once main clean · Issue #204 |
| 10 | Strict exact-optional slice 8 | 🎯 Priority | P2 | yes | strict slice agent | `docs/plans/autonomy.md` | Slice 7 landed: 347 diagnostics, zero TS2375/TS2379, baseline 395 → 347 · Issue #263 |
| 11 | Remote tab: full in-app Tailscale client managed in Dockflow, merged with SSH host management | ✨ Active | P1 | yes | Remote slice agent | `docs/plans/remote-tailscale.md`, ADR-0032 `docs/adr/0032-managed-tailscaled-remote-tab.md`, `src/panels/RemotePanel.tsx` | Slices 1–5 merged (managed per-account tailscaled, login/auth-key, Serve/Funnel, peers/ping/exit node/routes/DNS, taildrop, netcheck/whois, account switching, tailnet lock, health/certs); live login/serve verification needs Patrik's auth · Issue #212 |
| 12 | Desktop tiling + floating windows, both first-class | ✨ Active | P1 | yes | `agent/desktop-tiling-slice4` stack | `docs/plans/desktop-tiling.md` | Slice 1 merged; 2–4 built (per-workspace tiling memory, overview mini-maps, drag-swap/snap, window rules + editor, workspace management), merge-pending · Issue #213 |
| 13 | Zed theme/profile — Zed One Dark/Light exact hex as layer data, Zed theme JSON import | ✨ Active | P2 | yes | `agent/zed-profile` | `agent/zed-profile` (plan + `profiles/zed/` on branch) | Built, merge-pending · Issue #227 |
| 14 | Repository 42 | ✨ Active | P3 | yes | Repository slice agent | `docs/parity/github.md`, `docs/plans/github-client.md`, `docs/plans/github-i18n.md` | 39+40 merged: 171 checked / 5 open, i18n box checked, 2,165 `repository.*` keys EN/CS/SK; 41 built (Enterprise routing); remaining 5 boxes have no GitHub API · Issue #264 |
| 15 | Document next | ✨ Active | P2 | yes | Document slice agent | `docs/parity/document.md`, `agent/document-design`, `agent/document-layout`, `agent/document-references`, `agent/document-arrange` | §5 Design, §6 Layout + Arrange, §7 References built merge-pending: 192 checked / 599 open on stack · Issue #228 |
| 16 | Vector 27 | ✨ Active | P2 | yes | Vector slice agent | `docs/parity/illustrator.md`, `docs/plans/vector-patterns.md`, `docs/plans/vector-transforms.md`, `docs/plans/vector-type.md` | 23–26 built stacked: 418 checked / 296 open · Issue #265 |
| 17 | 3D 29 | ✨ Active | P3 | yes | 3D slice agent | `docs/parity/blender.md`, `docs/plans/blender-geometry-nodes.md`, `docs/plans/blender-particles.md` | 25–28 merged (node groups, world/light, geometry nodes, particles); compound boxes 0 checked / 715 open by convention · Issue #266 |
| 18 | CAD 35 | ✨ Active | P2 | yes | CAD slice agent | `docs/parity/fusion360.md`, `docs/plans/cad-viewport.md`, `docs/plans/cad-sketch-geometry.md`, `docs/plans/cad-export.md` | 619 checked / 130 open; slice 35 in PR; slice 35 viewport interaction in PR · Issue #235 |
| 19 | PCB 35 | ✨ Active | P2 | yes | PCB slice agent | `docs/parity/kicad.md`, `docs/plans/kicad-board-setup.md`, `docs/plans/kicad-annotation-erc.md` | 33+34 merged: 388 checked / 143 open, 391 kicad tools · Issue #267 |
| 20 | Music 35 | ✨ Active | P2 | yes | Music slice agent | `docs/parity/music.md`, `docs/plans/music-app.md`, `docs/plans/music-library-health.md` | 31–34 built stacked: 284 checked / 204 open, free sources live-verified · Issue #268 |
| 21 | Video 26 | ✨ Active | P2 | yes | Video slice agent | `docs/parity/video.md`, `docs/plans/video-hotkeys.md`, `docs/plans/video-player.md` | 24 merged, 25 built: 262 checked / 212 open · Issue #269 |
| 22 | Image 27 | ✨ Active | P3 | yes | Image slice agent | `docs/parity/photoshop.md`, `docs/plans/image-prepress.md`, `docs/plans/image-detail-verification.md` | 25+26 merged (§40 prepress, §41 detail, 346 image tools); compound boxes 0 checked / 602 open by convention · Issue #270 |
| 23 | VS Code next | ✨ Active | P2 | yes | VS Code slice agent | `docs/parity/vscode.md`, `docs/plans/vscode-profile.md`, `agent/vscode-next10` | next7–next10 built stacked: 296 checked / 355 open (colour keys, commands, editor options) · Issue #248 |
| 24 | Sheet 9 | ✨ Active | P2 | yes | Sheet slice agent | `docs/parity/sheet.md`, `docs/plans/sheet-app.md` | 4–8 built stacked: 45 checked / 809 open · Issue #271 |
| 25 | Slide 8 | ✨ Active | P2 | yes | Slide slice agent | `docs/parity/slide.md`, `docs/plans/slide-app.md` | 4–7 built stacked: 66 checked / 530 open · Issue #272 |
| 26 | Styling engine — rail overflow, zoom, region density, remaining customisation depth | 📦 Backlog | P1 | no | — | `docs/STYLING-ENGINE.md` | 238 checked / 37 open · Issue #258 |
| 23 | VS Code next17 | ✨ Active | P2 | yes | VS Code slice agent | `docs/parity/vscode.md`, `docs/plans/vscode-profile.md`, `agent/vscode-next10` | 345 checked / 306 open built; next7–16 merge-pending, next17 running · Issue #247 |
| 24 | Sheet 14 | ✨ Active | P2 | yes | Sheet slice agent | `docs/parity/sheet.md`, `docs/plans/sheet-app.md` | 126 checked / 728 open built; 12–13 merge-pending, 14 running; cell-styles branch `agent/annie-sheet-cell-styles` +4 Home Styles boxes (130/724 built, 116/738 on dev) · Issue #249 |
| 24 | Sheet 14 | ✨ Active | P2 | yes | Sheet slice agent | `docs/parity/sheet.md`, `docs/plans/sheet-app.md` | 130 checked / 724 open built; 12–13 merge-pending, 14 running, 15 cell styles (agent/annie-sheet-cell-styles) · Issue #249 |
| 25 | Slide 22 | ✨ Active | P2 | yes | `agent/slide-parity-slice22` | `.agents/notes/parity/slide.md`, `.agents/notes/plans/slide-masters.md` | §12 Layouts/Masters/Themes built merge-pending; 266 checked / 330 open; next §13 Shapes/Geometry/Fills/Effects · Issue #250 |
| 25 | Slide 12 | ✨ Active | P2 | yes | Slide slice agent | `docs/parity/slide.md`, `docs/plans/slide-app.md` | 110 checked / 487 open built; 4–11 need port onto split SlidePanel, 12 running · Issue #257 |
| 92 | App version display (Settings, Dockflow title, VS Code status) | ✨ Active | P2 | yes | `agent/app-version-display` | `package.json` 0.1.0 | Built merge-pending into dev via PR · Issue #251 |
| 93 | Dockflow floating windows = macOS/Windows setup (custom controls, scale minimise, liquid glass) | ✨ Active | P2 | yes | `agent/dockflow-floating-windows` | `c39e6d8d` | Built merge-pending; reconcile titlebar visibility with #92 · Issue #252 |
| 109 | museic verify on iPhone (background/lock/swipe) + free-team signing expiry renewal | ✨ Active | P2 | no | — | `~/workspace/projects/museic`, #78 | Installed v0.1.0; behaviour unverified; 7-day expiry · Issue #253 |
| 133 | Location selector icon right of label + position setting (Annie relay) | ✨ Active | P2 | yes | `agent/selection-icon-position` | `00673e93`, `general.locationSwitcherIconPosition` | Built merge-pending; default right, left setting · Issue #254 |
| 150 | Passkeys enable (PASSKEY_RP_ID/PASSKEY_ORIGIN env, enrol, verify ceremony) | ✨ Active | P2 | yes | `agent/passkey-plan` | Better Auth passkey | Implemented env-gated off; enable on ts.net origin after landing · Issue #255 |
| 14 | Repository 48 | ✨ Active | P3 | yes | Repository slice agent | `docs/parity/github.md`, `docs/plans/github-client.md`, `docs/plans/github-i18n.md` | 171 checked / 5 open; 47 built merge-pending, 48 respawn needed · Issue #229 |
| 17 | 3D 35 | ✨ Active | P3 | yes | 3D slice agent | `docs/parity/blender.md`, `docs/plans/blender-geometry-nodes.md`, `docs/plans/blender-particles.md` | Compound 0/715; slices 32–34 built merge-pending, 35 running · Issue #234 |
| 22 | Image 34 | ✨ Active | P3 | yes | Image slice agent | `docs/parity/photoshop.md`, `docs/plans/image-prepress.md`, `docs/plans/image-detail-verification.md` | Compound 0/688; slices 31–33 built merge-pending, 34 running · Issue #256 |
| 25 | Slide 20 | ✨ Active | P2 | yes | `agent/slide-parity-slice20` | `.agents/notes/parity/slide.md`, `.agents/notes/plans/slide-review.md` | §10 Review built merge-pending; 232 checked / 364 open; next §11 View · Issue #273 |
| 26 | Styling engine — rail overflow, zoom, region density, remaining customisation depth | 📦 Backlog | P1 | no | — | `docs/STYLING-ENGINE.md` | ~239 checked / 36 open · Issue #258 |
| 28 | God-files / code quality splits remaining — `github.ts`, `video.ts`, `image-core.ts`, `App.tsx` panel extraction; one-function-per-file everywhere | 📦 Backlog | P1 | no | — | `docs/CODE-QUALITY.md`, `agent/code-quality-github`, `agent/code-quality-video` | GitHub/video splits built merge-pending; max-file-lines ratchet over baseline · Issue #274 |
| 102 | Anyone programme implementation (from #99 audit): per-user workspace/data/SSH/MCP, admin roles/invite/transfer (not first-user-owner), parameterised ops/deployment origin, locale/region/timezone, generic fixtures | 📦 Backlog | P1 | no | — | `agent/anyone-audit`, `docs/ANYONE-AUDIT.md` | Audit done `682aecef` (Percy 219 hits, shared filesystem, hardcoded paths/hosts); small generic defaults fixed on branch; programme not started · Issue #275 |
| 110 | Public repo licence file + README/contributing + PR/issue templates (PR rules update everything) | 📦 Backlog | P1 | no | — | `marius-patrik/DockFlow`, #60 | Public since 22:07; licence decision #60 gates LICENSE · Issue #276 |
| 134 | Declarative layout JSON — composition fully declarable, app ships element registry + renderer; profiles as layout trees | 📦 Backlog | P1 | no | `agent/declarative-layout-plan` | `docs/plans/declarative-layout.md` | Plan written 23:32; D1–D4 decisions pending; migration from shellLayout v8 in 5 slices · Issue #277 |
| 29 | Autonomy remainder — Stryker/fast-check/type-aware lint (Patrik dependency picks), Renovate/CI activation on first GitHub push | 📦 Backlog | P2 | no | — | `docs/plans/autonomy.md` | Blocked on picks (#54) and push (#2) · Issue #278 |
| 30 | Strict-plus — exact-optional mass → adopt flag; then `noUncheckedIndexedAccess` | 📦 Backlog | P2 | no | — | `docs/plans/autonomy.md` | exact-optional baseline 347 diagnostics; noUncheckedIndexedAccess baseline 13,286 · Issue #279 |
| 31 | Sheet backlog — Sort & Filter / Data Tools, Charts (largest backlog) | 📦 Backlog | P2 | no | — | `docs/parity/sheet.md`, `docs/plans/sheet-app.md` | 126 checked / 728 open built; +4 cell-styles branch (130/724 built) · Issue #280 |
| 31 | Sheet backlog — Sort & Filter / Data Tools, Charts (largest backlog) | 📦 Backlog | P2 | no | — | `docs/parity/sheet.md`, `docs/plans/sheet-app.md` | 130 checked / 724 open built · Issue #280 |
| 32 | Slide backlog — Paragraph and remaining sections | 📦 Backlog | P2 | no | — | `docs/parity/slide.md`, `docs/plans/slide-app.md` | 110 checked / 487 open built; port needed · Issue #281 |
| 33 | Image backlog — deepen partials (canvas surfaces, co-edit), flip compound clauses | 📦 Backlog | P3 | no | — | `docs/parity/photoshop.md` | 0 checked / 688 open compound; slices 1–33 built · Issue #282 |
| 34 | 3D Model backlog — curve/volume nodes, simulation/repeat zones, image scopes | 📦 Backlog | P3 | no | — | `docs/parity/blender.md` | 0 checked / 715 open, same convention; slices 1–28 merged · Issue #283 |
| 35 | Document backlog — §8 Mailings, §9 Review, sections | 📦 Backlog | P2 | no | — | `docs/parity/document.md` | §18 Printing merge-pending (336/453 on branch); next §19 Keyboard Shortcuts · Issue #284 |
| 35 | Document backlog — §8 Mailings, §9 Review, sections | 📦 Backlog | P2 | no | — | `docs/parity/document.md` | 320 checked / 469 open built · Issue #284 |
| 36 | VS Code backlog — long-tail keys, debug/testing/extensions, Light Modern + visual suite, Codicons/Seti decision | 📦 Backlog | P2 | no | — | `docs/parity/vscode.md`, `docs/plans/vscode-profile.md` | 345 checked / 306 open built · Issue #285 |
| 37 | Vector backlog — Transforms/envelopes, file formats, customisation | 📦 Backlog | P2 | no | — | `docs/parity/illustrator.md`, `docs/plans/vector-transforms.md` | 477 checked / 237 open (slice-35 branch) · Issue #286 |
| 38 | CAD backlog — sketch remainder, solid modelling; native-format decoders are licence decisions | 📦 Backlog | P2 | no | — | `docs/parity/fusion360.md` | 528 checked / 190 open · Issue #287 |
| 35 | Document backlog — §8 Mailings, §9 Review, sections | 📦 Backlog | P2 | no | — | `docs/parity/document.md` | 317 checked / 472 open built · Issue #284 |
| 36 | VS Code backlog — long-tail keys, debug/testing/extensions, Light Modern + visual suite, Codicons/Seti decision | 📦 Backlog | P2 | no | — | `docs/parity/vscode.md`, `docs/plans/vscode-profile.md` | 345 checked / 306 open built · Issue #285 |
| 37 | Vector backlog — Transforms/envelopes, file formats, customisation | 📦 Backlog | P2 | no | — | `docs/parity/illustrator.md`, `docs/plans/vector-transforms.md` | 468 checked / 246 open · Issue #286 |
| 38 | CAD backlog — sketch remainder, solid modelling; native-format decoders are licence decisions | 📦 Backlog | P2 | no | — | `docs/parity/fusion360.md` | 522 checked / 196 open built · Issue #287 |
| 39 | Music backlog — library residency, catalogue/acquisition, shell-level playback surviving panel close | 📦 Backlog | P2 | no | — | `docs/parity/music.md`, `docs/plans/music-app.md` | 343 checked / 145 open built · Issue #288 |
| 40 | Video backlog — privacy & safety, OpenSubtitles key | 📦 Backlog | P3 | no | — | `docs/parity/video.md`, `docs/plans/video-player.md` | 315 checked / 159 open built · Issue #289 |
| 41 | PCB backlog — custom design rules, placement/routing remainder | 📦 Backlog | P2 | no | — | `docs/parity/kicad.md` | 421 checked / 110 open built · Issue #290 |
| 42 | UX checklist boxes (lag phase work) | 📦 Backlog | P2 | no | — | `docs/UX-IMPROVEMENTS.md` | 27 checked / 185 open; phases through 52 merged · Issue #291 |
| 43 | Land parity stacks serially (tip-first, union-resolve changelog/what's-new, re-home i18n keys) | 🔀 Integration | P1 | no | — | `scripts/merge-queue.ts`, `agent/document-references`, `agent/music-parity-slice34`, `agent/sheet-parity-slice8`, `agent/slide-parity-slice7`, `agent/vector-parity-slice26`, `agent/video-parity-slice25`, `agent/vscode-next10` | Land stacks via PRs into dev, tip-first (see Active rows for current stacks) · Issue #292 |
| 44 | Land feature branches | 🔀 Integration | P1 | no | — | `scripts/merge-queue.ts`, `agent/desktop-tiling-slice4`, `agent/zed-profile` | Tiling 7–12, Zed, version, floating, location-icon, chips, setup redesign · Issue #293 |
| 31 | Sheet backlog — Sort & Filter / Data Tools, Charts (largest backlog) | 📦 Backlog | P2 | no | — | `docs/parity/sheet.md`, `docs/plans/sheet-app.md` | 19 checked / 835 open merged; 45/809 on stack · Issue #280 |
| 32 | Slide backlog — Paragraph and remaining sections | 📦 Backlog | P2 | no | — | `docs/parity/slide.md`, `docs/plans/slide-app.md` | 23 checked / 573 open merged; 66/530 on stack · Issue #281 |
| 35 | Document backlog — §8 Mailings, §9 Review, sections | 📦 Backlog | P2 | no | — | `docs/parity/document.md` | §18 Printing merge-pending (336/453 on branch); next §19 Keyboard Shortcuts · Issue #284 |
| 36 | VS Code backlog — long-tail keys, debug/testing/extensions, Light Modern + visual suite, Codicons/Seti decision | 📦 Backlog | P2 | no | — | `docs/parity/vscode.md`, `docs/plans/vscode-profile.md` | 186 checked / 467 open merged; 296/355 on stack · Issue #285 |
| 37 | Vector backlog — Transforms/envelopes, file formats, customisation | 📦 Backlog | P2 | no | — | `docs/parity/illustrator.md`, `docs/plans/vector-transforms.md` | 372 checked / 342 open merged; 418/296 on stack · Issue #286 |
| 38 | CAD backlog — sketch remainder, solid modelling; native-format decoders are licence decisions | 📦 Backlog | P2 | no | — | `docs/parity/fusion360.md` | 522 checked / 196 open built · Issue #287 |
| 39 | Music backlog — library residency, catalogue/acquisition, shell-level playback surviving panel close | 📦 Backlog | P2 | no | — | `docs/parity/music.md`, `docs/plans/music-app.md` | 259 checked / 229 open merged; 284/204 on stack · Issue #288 |
| 31 | Sheet backlog — Sort & Filter / Data Tools, Charts (largest backlog) | 📦 Backlog | P2 | no | — | `docs/parity/sheet.md`, `docs/plans/sheet-app.md` | 126 checked / 728 open built · Issue #280 |
| 31 | Sheet backlog — Sort & Filter / Data Tools, Charts (largest backlog) | 📦 Backlog | P2 | no | — | `docs/parity/sheet.md`, `docs/plans/sheet-app.md` | 126 checked / 728 open built; +4 cell-styles branch (130/724 built) · Issue #280 |
| 31 | Sheet backlog — Sort & Filter / Data Tools, Charts (largest backlog) | 📦 Backlog | P2 | no | — | `docs/parity/sheet.md`, `docs/plans/sheet-app.md` | 130 checked / 724 open built · Issue #280 |
| 32 | Slide backlog — Paragraph and remaining sections | 📦 Backlog | P2 | no | — | `docs/parity/slide.md`, `docs/plans/slide-app.md` | 110 checked / 487 open built; port needed · Issue #281 |
| 33 | Image backlog — deepen partials (canvas surfaces, co-edit), flip compound clauses | 📦 Backlog | P3 | no | — | `docs/parity/photoshop.md` | 0 checked / 688 open compound; slices 1–33 built · Issue #282 |
| 34 | 3D Model backlog — curve/volume nodes, simulation/repeat zones, image scopes | 📦 Backlog | P3 | no | — | `docs/parity/blender.md` | 0 checked / 715 open, same convention; slices 1–28 merged · Issue #283 |
| 35 | Document backlog — §8 Mailings, §9 Review, sections | 📦 Backlog | P2 | no | — | `docs/parity/document.md` | 320 checked / 469 open built · Issue #284 |
| 35 | Document backlog — §8 Mailings, §9 Review, sections | 📦 Backlog | P2 | no | — | `docs/parity/document.md` | §18 Printing merge-pending (336/453 on branch); next §19 Keyboard Shortcuts · Issue #284 |
| 36 | VS Code backlog — long-tail keys, debug/testing/extensions, Light Modern + visual suite, Codicons/Seti decision | 📦 Backlog | P2 | no | — | `docs/parity/vscode.md`, `docs/plans/vscode-profile.md` | 345 checked / 306 open built · Issue #285 |
| 37 | Vector backlog — Transforms/envelopes, file formats, customisation | 📦 Backlog | P2 | no | — | `docs/parity/illustrator.md`, `docs/plans/vector-transforms.md` | 487 checked / 227 open (after slice 36 §22 web/export, merge-pending) · Issue #286 |
| 38 | CAD backlog — sketch remainder, solid modelling; native-format decoders are licence decisions | 📦 Backlog | P2 | no | — | `docs/parity/fusion360.md` | 528 checked / 190 open · Issue #287 |
| 37 | Vector backlog — Transforms/envelopes, file formats, customisation | 📦 Backlog | P2 | no | — | `docs/parity/illustrator.md`, `docs/plans/vector-transforms.md` | 468 checked / 246 open · Issue #286 |
| 38 | CAD backlog — sketch remainder, solid modelling; native-format decoders are licence decisions | 📦 Backlog | P2 | no | — | `docs/parity/fusion360.md` | 535 checked / 183 open (slice 32 branch) · Issue #287 |
| 39 | Music backlog — library residency, catalogue/acquisition, shell-level playback surviving panel close | 📦 Backlog | P2 | no | — | `docs/parity/music.md`, `docs/plans/music-app.md` | 343 checked / 145 open built · Issue #288 |
| 40 | Video backlog — privacy & safety, OpenSubtitles key | 📦 Backlog | P3 | no | — | `docs/parity/video.md`, `docs/plans/video-player.md` | 315 checked / 159 open built · Issue #289 |
| 41 | PCB backlog — custom design rules, placement/routing remainder | 📦 Backlog | P2 | yes | `agent/annie-pcb-42-routing-remainder` | `docs/parity/kicad.md`, `docs/plans/kicad-routing-remainder.md` | 451 checked / 80 open built (slice 41 merged, slice 42 routing remainder PR pending) · Issue #290 |
| 42 | UX checklist boxes (lag phase work) | 📦 Backlog | P2 | no | — | `docs/UX-IMPROVEMENTS.md` | 27 checked / 185 open; phases through 52 merged · Issue #291 |
| 111 | Tauri desktop build/signing/distribution (Mac build, native app in multipackage plan) | 📦 Backlog | P2 | no | — | `src-tauri/`, #91 | Scaffold only; no Rust on VM, builds on Mac · Issue #294 |
| 115 | DB slice 2: schema_version on jsonb document tables + inside-JSONB query test | 📦 Backlog | P2 | no | — | `docs/plans/database-design.md` | After #114 lands · Issue #295 |
| 116 | DB slice 3: audit_events + outbox (same-txn writes, NOTIFY poke) | 📦 Backlog | P2 | no | — | `docs/plans/database-design.md` | History only where it is the product · Issue #296 |
| 117 | DB slice 4: chat per-conversation seq + read cursors, keyset pagination | 📦 Backlog | P2 | no | — | `docs/plans/database-design.md` | Fixes cursor-skip risk · Issue #297 |
| 119 | DB slice 6: nodes identity table for new doc types; playlist join tables | 📦 Backlog | P2 | no | — | `docs/plans/database-design.md` | No polymorphic refs; existing types backfill opportunistically · Issue #298 |
| 120 | DB slice 7: search projection (search_chunks, tsvector/GIN, pg_trgm; pgvector when picked) | 📦 Backlog | P2 | no | — | `docs/plans/database-design.md` | Permission filter in-query · Issue #299 |
| 123 | Project Management app — Jira/Linear/Asana/ClickUp/MS Project parity, plan + contracts | 📦 Backlog | P2 | no | `agent/project-management-plan` | `docs/parity/project-management.md`, `.agents/notes/plans/project-management.md` | Plan done 2026-12-28: 0/175 checked, 12 slices, D1-D7 defaults · Issue #300 |
| 135 | Language packs swappable in VS Code format extended — `contributes.localizations` pack container, `translations/*.i18n.json` contents, `package.nls`/`bundle.l10n` import/export, per-key layering + user overrides, live switching, validator, EN/CS/SK migration | 📦 Backlog | P2 | yes | `agent/language-pack-format-plan` | `docs/plans/language-pack-format.md` | Plan only 23:32; decisions §8 (canonical payload, layering, distribution, RTL, ICU) pending Patrik · Issue #301 |
| 148 | Game-dev capability plan into repo + parity checklist + PLAN row | 📦 Backlog | P2 | no | — | `~/workspace/goals/dockflow-project/files/game-dev-capability-plan.md` | Plan only outside repo; decisions D1-D8 pending; after cleanup · Issue #302 |
| 149 | Project management app plan (pm_* schema, pm.* MCP, 12 slices) | 📦 Backlog | P2 | no | `agent/project-management-plan` | parity 0/175 | Plan merge-pending/landed check; decisions D1-D7 defaults · Issue #303 |
| 27 | Repository remainder — 5 boxes with no GitHub API (PATs, sessions, pin/unpin, social-preview upload, native convert-to-discussion) | 📦 Backlog | P3 | no | — | `docs/parity/github.md` | 171 checked / 5 open · Issue #304 |
| 33 | Image backlog — deepen partials (canvas surfaces, co-edit), flip compound clauses | 📦 Backlog | P3 | no | — | `docs/parity/photoshop.md` | 0 checked / 602 open, compound boxes unchecked by convention; slices 1–26 landed · Issue #282 |
| 34 | 3D Model backlog — curve/volume nodes, simulation/repeat zones, image scopes | 📦 Backlog | P3 | no | — | `docs/parity/blender.md` | 0 checked / 715 open, same convention; slices 1–28 merged · Issue #283 |
| 40 | Video backlog — privacy & safety, OpenSubtitles key | 📦 Backlog | P3 | no | — | `docs/parity/video.md`, `docs/plans/video-player.md` | 254 checked / 220 open merged; 262/212 on stack · Issue #289 |
| 122 | DB: UUIDv7 for new user-visible tables (33 serial PKs ratchet in db-audit) | 📦 Backlog | P3 | no | — | `scripts/db-audit.ts` | Migrate existing only when touched · Issue #305 |
| 143 | Branch hygiene automation — WIP limit, ancestor deletion, merged cleanup, local/remote sync, auto-land (never pile up again) | 🔀 Integration | P0 | yes | `agent/branch-hygiene-auto` | PR #65 | Open PR #65 BLOCKED at 01:30; land + verify workflow runs · Issue #306 |
| 144 | Land remaining open PRs into dev (Annie CI/vector/document/sheet/CAD, ci-green, ci-up-to-date-fast) | 🔀 Integration | P0 | yes | multiple | PRs #40 #41 #45 #46 #48 #50 #51 #58 #64 #66 #67 #68 | 17 open PRs measured 01:30 incl. drafts #52 #55 #63 #67 and promotion #2 · Issue #307 |
| 43 | Land parity stacks serially (tip-first, union-resolve changelog/what's-new, re-home i18n keys) | 🔀 Integration | P1 | no | — | `scripts/merge-queue.ts`, `agent/document-references`, `agent/music-parity-slice34`, `agent/sheet-parity-slice8`, `agent/slide-parity-slice7`, `agent/vector-parity-slice26`, `agent/video-parity-slice25`, `agent/vscode-next10` | Document design/layout/references/arrange, music 31–34, sheet 4–8, slide 4–7, vector 23–26, video 25, vscode next7–next10, image 27 · Issue #292 |
| 44 | Land feature branches | 🔀 Integration | P1 | no | — | `scripts/merge-queue.ts`, `agent/desktop-tiling-slice4`, `agent/zed-profile` | Tiling 7–12, Zed, version, floating, location-icon, chips, setup redesign · Issue #293 |
| 45 | Land styling branches | 🔀 Integration | P1 | no | — | `scripts/merge-queue.ts`, `agent/styling-rail-overflow-menu`, `docs/STYLING-ENGINE.md` | Rail-overflow-menu (region-density + older styling stack landed) · Issue #308 |
| 48 | Land strict + integration-verify branches | 🔀 Integration | P1 | no | — | `scripts/merge-queue.ts`, `agent/integration-verify-5` | Strict exact-optional 8, integration-verify-5 · Issue #309 |
| 49 | Full verify on a quiet tree (build/bundle/headless/e2e/typecheck/docs); ratchets over baseline (tier-3: never raise baselines); theme-drift FAILs; contrast/knip baseline shrinks | 🔀 Integration | P1 | no | — | `scripts/verify.ts`, `docs/plans/autonomy.md` | biomeIgnore, paletteColorClasses, anyAnnotation, tsExpectError, maxFileLines, filesOver800/1200Lines, agentsMdLines over baseline · Issue #310 |
| 108 | Merge-artefact gate + autonomy slices landing (hotspot/flaky/evidence/metrics/merge-forecast/failure-recovery) | 🔀 Integration | P1 | no | — | `agent/autonomy-merge-artefacts` + autonomy stack | Built merge-pending; fused whats-new/i18n/settings recurring root cause · Issue #311 |
| 46 | Land UX phases | 🔀 Integration | P2 | no | — | `scripts/merge-queue.ts`, `docs/UX-IMPROVEMENTS.md` | Phases 47/48/49/50/51/53 (52 merged) · Issue #312 |
| 47 | Land code-quality splits | 🔀 Integration | P2 | no | — | `scripts/merge-queue.ts`, `agent/code-quality-github`, `agent/code-quality-video`, `docs/CODE-QUALITY.md` | GitHub, github-wiki, video, music-social, sheet (+ older splits landed 21:56) · Issue #313 |
| 50 | Delete test accounts; flip UX boxes after screenshot evidence; latency re-verify against perf budget | 🔀 Integration | P3 | no | — | `docs/UX-IMPROVEMENTS.md`, `scripts/perf-budget.ts` | Cleanup after merges settle · Issue #314 |
| 51 | `.env` keys (never chat): Google OAuth client, AI provider key, `DOCKFLOW_MCP_TOKEN`, `OPENSUBTITLES_API_KEY` + account; Apple sign-in needs paid developer account + verified HTTPS domain | 🙋 Decisions | P1 | no | — | Dockflow `.env` | After keys: restart API, test sign-in/linking/data pulls; Google redirect `http://127.0.0.1:5173/api/auth/callback/google` · Issue #315 |
| 60 | AGPL/GPL licence decisions if commercialising (MuPDF, ffmpeg GPL, Essentia, libredwg) | 🙋 Decisions | P1 | no | — | `docs/parity/illustrator.md`, `docs/parity/video.md` | Sharper now the repo is going public (#2) · Issue #316 |
| 62 | Integration-verify tier-3 gate-script/baseline changes review | 🙋 Decisions | P1 | no | — | `scripts/verify.ts`, `agent/integration-verify-5` | Genuine fixes, baselines only shrunk; flagged for review · Issue #317 |
| 63 | Annie connection: how Dockflow connects to the other target, merge/publish/delete hard gates here, timezone Bratislava vs Prague, comms style; relationship to Patrik Marius still unstated | 🙋 Decisions | P1 | no | — | Annie connection (ongoing-exchange rule saved 21:48) | Unanswered: relationship, coordination role, ratified target, gates, Prague/Bratislava, OLED/no-purple · Issue #318 |
| 91 | Multipackage workspace plan — one package per domain, core views/actions subfolders, apps web/server/cli/mcp/native, one file per feature | 🙋 Decisions | P1 | no | — | `agent/multipackage-plan`, `docs/plans/multipackage-workspace.md` | Planning only, nothing migrated; D2–D8 dialogs pending (D2 linker shown) · Issue #319 |
| 105 | Confirm dev/main interpretation: dev = integration PR-merge-only, main = promotion PR only (vs literal dev only pushed from main) | 🙋 Decisions | P1 | no | — | #90, #2 | Implemented that way; Patrik not yet confirmed/reversed · Issue #320 |
| 106 | Annie standards applicability: OLED grayscale/no-purple defaults, mobile-first one-tree, event ledger, fail-closed, provenance; coordination role; Dockflow = ratified target; import life/school or touch frozen/private-agents | 🙋 Decisions | P1 | no | — | #63, Annie connection | Relayed redesigns built (#100/#101); standards adoption unconfirmed; Percy asked coordination confirm 22:30, unanswered · Issue #321 |
| 118 | DB slice 5: workspaces + workspace_id + RLS defense-in-depth + cross-tenant tests | 🙋 Decisions | P1 | no | — | `docs/plans/database-design.md` | Gated on sharing/collaboration call; user_id is tenant key until then · Issue #322 |
| 136 | Database contracts: workspaces/nodes/RLS/JSONB/migrations/outbox/search/blobs, slices DB-1…DB-12 | 🙋 Decisions | P1 | no | `agent/db-contracts-plan` | `docs/plans/database-contracts.md` | Contract written 2026-12-28; decisions D1–D11 (blob backend, pgvector/embeddings, human chat, link shares, filename case, trash retention, workspace UI, Yjs, quota, audit retention, kind registry) await Patrik; proposed defaults let DB-1 start · Issue #323 |
| 137 | VS Code format extended — icons/file-icons/settings/keybindings/profiles (.code-profile) lossless import/export | 🙋 Decisions | P1 | yes | `agent/vscode-format-extended` | `docs/plans/vscode-format-extended.md` | Plan only 23:31; D1–D6 decisions pending · Issue #324 |
| 52 | Codicons / Seti file icons bundled dependency (VS Code profile) | 🙋 Decisions | P2 | no | — | `docs/parity/vscode.md`, `.data/resourcepacks/vscode/` | Icon-pack import exists; bundling is the pick · Issue #325 |
| 53 | CAD solver: custom LM vs planegcs confirmation | 🙋 Decisions | P2 | no | — | `docs/parity/fusion360.md` | Custom solver shipped; confirmation pending · Issue #326 |
| 54 | Stryker mutation + fast-check installs; type-aware lint | 🙋 Decisions | P2 | no | — | `docs/plans/autonomy.md` | Dependency picks, discuss trade-offs first · Issue #327 |
| 55 | Document align shortcuts Ctrl+L/E/R/J conflict | 🙋 Decisions | P3 | no | — | `docs/parity/document.md` | Shortcut conflict needs Patrik call · Issue #328 |
| 56 | Image AI model sourcing, proprietary RAW decoder, HEIC/JXL/EXR/HDR/PSB + Adobe-binary preset decoders | 🙋 Decisions | P3 | no | — | `docs/parity/photoshop.md` | Status-only until decoder/licence picks · Issue #329 |
| 57 | Vector DWG decoder; licensed colour books (Pantone etc.) | 🙋 Decisions | P3 | no | — | `docs/parity/illustrator.md` | Status-only until picks · Issue #330 |
| 58 | CAD native-format decoders (SAT/Parasolid/Fusion/Inventor/SolidWorks/CATIA/NX/Creo/DWG/Rhino/SketchUp), manufacturer search provider | 🙋 Decisions | P3 | no | — | `docs/parity/fusion360.md`, `docs/plans/cad-import.md` | Status-only until picks · Issue #331 |
| 59 | Music: MIDI/tracker/TAK, Chromaprint/AcoustID key, scrobble keys (Last.fm/ListenBrainz/Jamendo/Genius) | 🙋 Decisions | P3 | no | — | `docs/parity/music.md`, `docs/plans/music-formats.md` | Keys go in `.env`, never chat · Issue #332 |
| 61 | Companion browser extension | 🙋 Decisions | P3 | no | — | `docs/plans/browser-keychain-trust-boundary.md`, ADR-0014 `docs/adr/0014-scramjet-browser-deferred-extension.md` | Deferred by Patrik · Issue #333 |
| 138 | CI up-to-date enforcement + auto-update/rebase workflows — strict required checks dev+main, `Up to date with base` job, push/schedule/dispatch auto-update, `/update-branch` + `/rebase` commands | 🛠️ Infra | P0 | yes | `agent/ci-up-to-date-rebase` | `.agents/notes/plans/ci-up-to-date-branches.md`, `.github/workflows/update-branches.yml`, `scripts/update-pr-branches.ts` | Merged PR #33 into dev; protection + allow_update_branch applied via API · Issue #334 |
| 67 | Live client: Mac 127.0.0.1:5173 + tailnet Serve :8443 + Space; stack self-recovers (systemd + watchdog) | 🛠️ Infra | P1 | no | — | `ops/tunnel.sh`, `ops/systemd/`, Dockflow Live Client Space | Health green after i18n fix 23:12; load from parallel agents is the risk · Issue #335 |
| 112 | Load management: keep max capacity without making live client unusable (load 37–70 caused 504s/headless timeouts) | 🛠️ Infra | P1 | yes | — | slot allocator, heavy-gate max 2 | Standing tension: Patrik keep-at-max vs usable client · Issue #336 |
| 121 | DB slice 8: production migrations (generate+migrate, expand-contract) + PITR backup/restore drill | 🛠️ Infra | P1 | no | — | `docs/plans/database-design.md`, #65 | Never db:push in production · Issue #337 |
| 139 | Release assets all platforms server+client, version = commit count (never resets) | 🛠️ Infra | P1 | yes | `agent/release-assets` | `.github/workflows/release.yml`, `docs/plans/release-assets.md` | Workflow+scripts built; first release = dispatch from main after promotion; unsigned (Apple/Windows/updater secrets pending), desktop client-server pairing follow-up · Issue #338 |
| 146 | CI Verify green — ratchets/god-files, bundle budget, smoke failures (main promotion gate) | 🛠️ Infra | P1 | no | `agent/verify-bundle-budget-red` | bundle: i18n re-fused eager 387kB removed, slim lazy index restored, EN/CS/SK 7611 leaves parity; full build still parse-blocked in 21 other files, re-measure bundle after parse repair | Four checks green; Verify red: maxFileLines 6724>2236, filesOver800 127>31; split files one-function-per-file, do not raise baselines without Patrik · Issue #339 |
| 64 | ensure-stack reinstalls after VM replacement: CAD kernel venv, aria2, yt-dlp (ngspice done) | 🛠️ Infra | P2 | no | — | `ops/ensure-stack.sh`, `ops/systemd/` | Manual recovery: `ops/ensure-stack.sh` · Issue #340 |
| 65 | Backup/restore + production serving | 🛠️ Infra | P2 | no | — | `ops/ensure-stack.sh` | Backup previously declined; public GitHub push now instructed · Issue #341 |
| 66 | Pre-commit hook inactive (`core.hooksPath=/dev/null` runtime-set; enforcement is dispatch/merge-queue/guard — do not retry) | 🛠️ Infra | P3 | no | — | `scripts/merge-queue.ts`, `scripts/worktree-guard.ts` | Known, accepted · Issue #342 |
| 151 | Sheet 20 — Data Tools What-If | ✨ Active | P2 | yes | agent/sheet-parity-slice20 | `docs/parity/sheet.md`, `docs/plans/sheet-what-if.md` | 195 checked / 666 open built; slice 19 PR #113, slice 20 stacked on it, PR into dev pending · Issue #343 |
| 152 | Sheet 21 — Forecast | ✨ Active | P2 | yes | agent/sheet-parity-slice21 | `docs/parity/sheet.md`, `docs/plans/sheet-forecast.md` | 199 checked / 662 open built; stacked on slice 20 PR #124, PR into dev pending · Issue #344 |
| 153 | Sheet 22 — Review comments/notes/statistics/accessibility | ✨ Active | P2 | yes | agent/sheet-parity-slice22 | `docs/parity/sheet.md`, `docs/plans/sheet-review.md` | 207 checked / 654 open built; stacked on slice 21 PR #135, PR into dev pending · Issue #345 |
| 154 | Sheet 23 — View workbook views/show/zoom/window | ✨ Active | P2 | yes | agent/sheet-parity-slice23 | `docs/parity/sheet.md`, `docs/plans/sheet-view.md` | 232 checked / 629 open built; stacked on slice 22 PR #141, PR into dev pending · Issue #346 |
| 1 | Client blank-screen fix — fused imports/JSX on main (PinnedApps, ShellLayout, App, i18n) + API crash-loop (duplicate exports in `src/server/chat.ts`) | ✅ Done | — | no | — | `src/components/PinnedApps.tsx`, `src/server/chat.ts` | Console errors fixed merged `34234fa0`; i18n fusion fixed + headless clean 23:12; icons/409/animateOnHover landing (#88); hard-reload |
| 3 | This TODO table + `PLAN.md` symlink landing | ✅ Done | — | no | — | `.agents/TODO.md`, `PLAN.md`, `.agents/AGENTS.md` | Table columns #/Item/Section/Priority/Active/Branch/Related/Status; landing 23:14 |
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
| 89 | Pick-a-look activation fix | ✅ Done | — | no | — | `OnboardingProfilePicker` | Merged `facf7916`, headless click-verified macOS/VS Code/Claude; hard-reload |
| 90 | Protected dev branch (PR-only, worktrees branch off dev, main promotion PR) | ✅ Done | — | no | — | `dev` `7246ede9` | Protection + direct-push rejection verified; live-checkout flip is #2 |
| 94 | Windows XP profile (Luna, green start pill, Tahoma) | ✅ Done | — | no | — | `.data/resourcepacks/windows-xp/` | Merged `9e9d7980`, screenshot-verified; hard-reload, pick in Pick a look |
| 95 | `docs/` renamed to `.agents/notes/`, root `docs` symlink | ✅ Done | — | no | — | `.agents/notes/` | Merged `a90ed091` |
| 96 | Todo moved to `.agents/TODO.md`, root symlink `PLAN.md` | ✅ Done | — | no | — | `PLAN.md` → `.agents/TODO.md` | Landing with #3 table, 23:14 |
| 104 | Sustainable GitHub push auth for VM (every commit straight to GitHub) | ✅ Done | — | no | — | Mac-bundle route (interim) | VM gh logged in as marius-patrik verified 2026-12-28 01:04; direct push works |
| 113 | One shell sidebar — merge activity rail + shell sidebar + secondary tab sidebar into one slot, adjustable width/position/visibility layers | ✅ Done | — | no | — | `docs/plans/one-shell-sidebar.md`, `src/lib/shell-sidebar/resolve-shell-sidebar.ts` | Merged PR #20 into dev; hard-reload |
| 125 | Push to new public GitHub repo `DockFlow` on Patrik's account (secret scan first, CI activates on push) | ✅ Done | — | no | — | `.github/workflows/ci.yml`, `scripts/secret-scan.ts` | Secret-scan history sweep clean (0 findings); push instructed 21:43, running |
| 126 | This TODO list canonicalisation + table format | ✅ Done | — | no | — | `TODO.md`, `.agents/AGENTS.md` | Table + shared Priority/Active/Branch/Artefacts columns, 22:07–22:09 |
| 140 | Database design binding rules + contract (workspace tenant/RLS, nodes, JSONB split, migrations, outbox) | ✅ Done | — | no | `agent/db-design-rules` | `.agents/AGENTS.md` § Database design, `docs/plans/database-design.md` | Research applied 2026-12-27; AGENTS 475→451 lines, ratchet baseline shrunk |
| 141 | Merge lander: PRs #6/#7/#9/#10/#11/#12/#13/#14/#15/#16/#17/#18/#19/#21 landed into dev via integration PR | ✅ Done | — | no | `agent/merge-lander-20261228` | Union-resolved changelog/whats-new/TODO/i18n; client+server bundle verified | 2026-12-28 |
| 142 | `.data/` folder — profiles renamed to resource packs `.data/resourcepacks/<pack>/{languages,layouts,profiles,icons/file,icons/ui,themes}`, files named per pack, multiple options each; user mirror `.data/user-profiles/` | ✅ Done | — | no | `agent/data-profiles-resourcepacks` | `docs/plans/data-folder.md` | Built merge-pending via PR into dev; renumber on land if 124 collides |
| 147 | Requests log — every Dockflow message verbatim in .agents/requests + skill | ✅ Done | — | no | — | `.agents/requests/2026-12-28.md` | Landed on dev; seeded 00:42 + 01:07-01:30 messages |
| 96 | Todo moved to `.agents/TODO.md`, root symlink `PLAN.md` | 🚨 Urgent | P0 | yes | `agent/todo-table-plan-land` | `PLAN.md` → `.agents/TODO.md` | Landing with #3 table, 23:14 · Issue #347 |
| 97 | Login flow production polish — confirm password, strength meter, 2FA (TOTP/passkey) plan | ✨ Active | P1 | yes | login agent | Better Auth, zxcvbn | Running 23:07 · Issue #214 |
| 98 | Remove special-case Percy implementation — app is for anyone | ✨ Active | P1 | yes | `agent/assistant-generalise` | Chat/bridge/owner-only surfaces | Running 23:09 · Issue #215 |
| 99 | Audit: places app is not designed for anyone (hardcoded Patrik/Percy/Mac/tailnet/account/paths, single-user) | ✨ Active | P1 | yes | `agent/anyone-audit` | Audit doc + PLAN queue | Running 23:10 · Issue #216 |
| 100 | Setup modal + panel menu + Settings menu/shortcut chips redesign; Setup readability fix (unreadable 23:13) | ✨ Active | P1 | yes | `agent/setup-panel-redesign`, `agent/settings-menu-chips` | Screenshots in pwtest | Built merge-pending; readability fix running · Issue #217 |
| 113 | One shell sidebar — merge activity rail + shell sidebar + secondary tab sidebar into one slot, adjustable width/position/visibility layers | ✨ Active | P1 | yes | `agent/slot-11-one-shell-sidebar` | `docs/plans/one-shell-sidebar.md`, `src/lib/shell-sidebar/resolve-shell-sidebar.ts` | Merged PR #20 into dev; hard-reload · Issue #348 |
| 116 | Release assets all platforms server+client, version = commit count (never resets) | 🛠️ Infra | P1 | yes | `agent/release-assets` | `.github/workflows/release.yml`, `docs/plans/release-assets.md` | Workflow+scripts built; first release = dispatch from main after promotion; unsigned (Apple/Windows/updater secrets pending), desktop client-server pairing follow-up · Issue #338 |
| 115 | Merge lander: PRs #6/#7/#9/#10/#11/#12/#13/#14/#15/#16/#17/#18/#19/#21 landed into dev via integration PR | ✅ Done | — | no | `agent/merge-lander-20261228` | Union-resolved changelog/whats-new/TODO/i18n; client+server bundle verified | 2026-12-28 |
| 114 | CI up-to-date enforcement + auto-update/rebase workflows — strict required checks dev+main, `Up to date with base` job, push/schedule/dispatch auto-update, `/update-branch` + `/rebase` commands | 🛠️ Infra | P0 | yes | `agent/ci-up-to-date-rebase` | `.agents/notes/plans/ci-up-to-date-branches.md`, `.github/workflows/update-branches.yml`, `scripts/update-pr-branches.ts` | Merged PR #33 into dev; protection + allow_update_branch applied via API · Issue #334 |
| 113 | Declarative layout JSON — composition fully declarable, app ships element registry + renderer; profiles as layout trees | 📦 Backlog | P1 | no | `agent/declarative-layout-plan` | `docs/plans/declarative-layout.md` | Plan written 23:32; D1–D4 decisions pending; migration from shellLayout v8 in 5 slices · Issue #277 |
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

- [ ] **4** Styling next slice (setup + panel-menu redesign built
      `agent/setup-panel-redesign` merge-pending; minimize/genie merged 21:57,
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
      boundaries, nested AGENTS.md, secret scan, worktree-audit
      merged; hotspot-rank + flaky-quarantine + evidence-bundle +
      metrics + failure-recovery + merge-forecast +
      merge-artefacts gate (item 17, `agent/autonomy-merge-artefacts`)
      built merge-pending; `docs/plans/autonomy.md`)
- [ ] **8** Integration verify 5 (`agent/integration-verify-5`)
- [ ] **8** Integration verify 8 built (`agent/integration-verify-8` stacked on 7:
      format+lint gates green, theme drift + 6 unit fails fixed;
      contrast baseline shrink-only + shrunk 35→34; typecheck OOM, ratchets/knip/smoke debt remains); slice 5
      branch also unmerged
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
- [ ] **2o** CAD 35 built (`agent/cad-parity-slice31` off main tip:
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
- [ ] **18** CAD 35 (21–25 merged: 481/237)
- [ ] **16** Vector 31 (28 merged, 29+30+31 built merge-pending: 458/256, §23 preferences + §24 accessibility + §25 i18n)
- [ ] **16** Vector 33 (28 merged, 29+30+31+32+33 built merge-pending: 468/246, §23 preferences + §24 accessibility + §25 i18n + §26 formats + §27 core engine)
- [ ] **17** 3D 29 (25–28 merged, geometry nodes + particles/world)
- [ ] **18** CAD 34 built merge-pending (578/140, history depth; stack 31+32+33+34)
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
- [ ] **88** App version display (Patrik 22:47) — Settings header +
      `app-version` shell element (Dockflow title bar, VS Code status
      bar, other profiles skip; `general.appVersionFormat`); versioning
      commit-count based, never resets: `0.1.<total commits>` derived
      at dev/build/server start, stamp on promotion
      (`docs/plans/commit-count-versioning.md`); built on
      `agent/commit-count-version` stacked on
      `agent/app-version-display`, merge-pending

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
- [ ] **3h** CAD 578/140 — export landed on stack; native-format decoders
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
- [ ] **37** Vector 431/283 — file formats, customisation,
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
- [ ] Create a Google OAuth client (Cloud Console → APIs & Services → Credentials)
      - JavaScript origin: `http://127.0.0.1:5173`
      - Redirect URI: `http://127.0.0.1:5173/api/auth/callback/google`
      - Consent screen in Testing mode, self as test user
      - Put `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` in `.env`
- [ ] Restart the API (`ops/ensure-stack.sh`) and test Google sign-in,
      account linking, and the Drive / Calendar data pulls
- [ ] Apple: needs a paid Apple Developer account and a verified HTTPS
      domain (Apple rejects `127.0.0.1` return URLs). When Dockflow has a
      domain, create a Services ID + key and set `APPLE_CLIENT_ID`,
      `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` in `.env`.

## Styling engine (`docs/STYLING-ENGINE.md`, 217 done / 38 open)

- [x] §N rail overflow menu mode (`general.railOverflow` = menu) —
      built on `agent/styling-rail-overflow-menu`, merge pending
- [ ] Remaining §A–§Y boxes: see checklist (several built on
      unmerged `agent/styling-*` branches awaiting merge)
| 101 | Host setup Mac (not running) + desktop autostart/continuous dev update; proper update feature + dev version switching replaces scaffold | ✨ Active | P1 | yes | `agent/host-update-autostart` | `ops/host/`, `docs/plans/update-and-version-switching.md` | Scaffold built; plan slices 1–4, D1–D3 pending · Issue #218 |
| 101 | Database design binding rules + contract (workspace tenant/RLS, nodes, JSONB split, migrations, outbox) | ✅ Done | — | no | `agent/db-design-rules` | `.agents/AGENTS.md` § Database design, `docs/plans/database-design.md` | Research applied 2026-12-27; AGENTS 475→451 lines, ratchet baseline shrunk |
| 101 | Database contracts: workspaces/nodes/RLS/JSONB/migrations/outbox/search/blobs, slices DB-1…DB-12 | 🙋 Decisions | P1 | no | `agent/db-contracts-plan` | `docs/plans/database-contracts.md` | Contract written 2026-12-28; decisions D1–D11 (blob backend, pgvector/embeddings, human chat, link shares, filename case, trash retention, workspace UI, Yjs, quota, audit retention, kind registry) await Patrik; proposed defaults let DB-1 start · Issue #323 |
| 101 | Swap all JSON files to YAML (repo config/data) | ✨ Active | P1 | yes | `agent/yaml-swap` | `.agents/notes/plans/yaml-swap.md`, `profiles/*.yaml`, `settings.yaml` | 67/75 converted round-trip verified; 8 tool-mandated JSON remain (package/tsconfig/biome/components/renovate/knip/Tauri×2); merge-pending PR into dev · Issue #222 |
| 114 | Database design research integrated — plan, audit, slice 1 indexes/pool/db-audit | ✨ Active | P1 | yes | `agent/database-design-integration` | `docs/plans/database-design.md`, `scripts/db-audit.ts` | 46 tables audited; slice 1 built merge-pending, db:push + API restart on merge · Issue #220 |
| 115 | DB slice 2: schema_version on jsonb document tables + inside-JSONB query test | 📦 Backlog | P2 | no | — | `docs/plans/database-design.md` | After #114 lands · Issue #295 |
| 116 | DB slice 3: audit_events + outbox (same-txn writes, NOTIFY poke) | 📦 Backlog | P2 | no | — | `docs/plans/database-design.md` | History only where it is the product · Issue #296 |
| 117 | DB slice 4: chat per-conversation seq + read cursors, keyset pagination | 📦 Backlog | P2 | no | — | `docs/plans/database-design.md` | Fixes cursor-skip risk · Issue #297 |
| 118 | DB slice 5: workspaces + workspace_id + RLS defense-in-depth + cross-tenant tests | 🙋 Decisions | P1 | no | — | `docs/plans/database-design.md` | Gated on sharing/collaboration call; user_id is tenant key until then · Issue #322 |
| 119 | DB slice 6: nodes identity table for new doc types; playlist join tables | 📦 Backlog | P2 | no | — | `docs/plans/database-design.md` | No polymorphic refs; existing types backfill opportunistically · Issue #298 |
| 120 | DB slice 7: search projection (search_chunks, tsvector/GIN, pg_trgm; pgvector when picked) | 📦 Backlog | P2 | no | — | `docs/plans/database-design.md` | Permission filter in-query · Issue #299 |
| 121 | DB slice 8: production migrations (generate+migrate, expand-contract) + PITR backup/restore drill | 🛠️ Infra | P1 | no | — | `docs/plans/database-design.md`, #65 | Never db:push in production · Issue #337 |
| 122 | DB: UUIDv7 for new user-visible tables (33 serial PKs ratchet in db-audit) | 📦 Backlog | P3 | no | — | `scripts/db-audit.ts` | Migrate existing only when touched · Issue #305 |
| 101 | DB audit vs database-design research — gaps/risks/counts, fix sequence | ✨ Active | P1 | yes | `agent/db-audit` | `docs/DB-AUDIT.md` | 46 tables, 0 migrations/RLS/workspace/audit; P0 push-only + no backup, app-only isolation · Issue #223 |
| 123 | Project Management app — Jira/Linear/Asana/ClickUp/MS Project parity, plan + contracts | 📦 Backlog | P2 | no | `agent/project-management-plan` | `docs/parity/project-management.md`, `.agents/notes/plans/project-management.md` | Plan done 2026-12-28: 0/175 checked, 12 slices, D1-D7 defaults · Issue #300 |
| 124 | `.data/` folder — profiles renamed to resource packs `.data/resourcepacks/<pack>/{languages,layouts,profiles,icons/file,icons/ui,themes}`, files named per pack, multiple options each; user mirror `.data/user-profiles/` | ✅ Done | — | no | `agent/data-profiles-resourcepacks` | `docs/plans/data-folder.md` | Built merge-pending via PR into dev; renumber on land if 124 collides |
| 101 | Database parity — PostgreSQL/Drizzle checklist vs 2026-12-27 research (workspaces/nodes/RLS, migrations, search, blobs, audit/outbox, backup, DB tests) | ✨ Active | P1 | yes | `agent/database-parity-checklist` | `docs/parity/database.md` | 31 checked / 160 open (191); checklist built merge-pending, implementation slices next · Issue #224 |
| 101 | Layout edit mode: sidebar always editable (hidden/collapsed/zen), tab bar draggable + inspector, generated forms for all settings/theme vars, chevrons placeable, drag everything | ✨ Active | P1 | yes | `agent/layout-edit-everything` | `docs/plans/layout-edit-everything.md` | Built, headless verifying; merge via PR into dev · Issue #225 |
| 113 | VS Code format extended — icons/file-icons/settings/keybindings/profiles (.code-profile) lossless import/export | 🙋 Decisions | P1 | yes | `agent/vscode-format-extended` | `docs/plans/vscode-format-extended.md` | Plan only 23:31; D1–D6 decisions pending · Issue #324 |
| 124 | Context menu: clipboard at root all profiles; Windows/macOS/VS Code native menu replication | ✨ Active | P1 | yes | `agent/context-menu-profiles` | `.agents/notes/plans/context-menu-profiles.md`, `profiles/{windows,macos,vscode}/context-menu.json` | Built merge-pending via PR into dev; unit 16/16; hard-reload after merge · Issue #221 |
| 113 | Language packs swappable in VS Code format extended — `contributes.localizations` pack container, `translations/*.i18n.json` contents, `package.nls`/`bundle.l10n` import/export, per-key layering + user overrides, live switching, validator, EN/CS/SK migration | 📦 Backlog | P2 | yes | `agent/language-pack-format-plan` | `docs/plans/language-pack-format.md` | Plan only 23:32; decisions §8 (canonical payload, layering, distribution, RTL, ICU) pending Patrik · Issue #301 |

- [x] **89** Login polish + 2FA (Patrik 23:07): confirm password,
      zxcvbn strength, TOTP + backup codes via Better Auth plugin,
      passkey plan (`docs/plans/login-2fa.md`, `agent/login-polish`)
| 113 | One shell sidebar — merge activity rail + shell sidebar + secondary tab sidebar into one slot, adjustable width/position/visibility layers | ✨ Active | P1 | yes | `agent/slot-11-one-shell-sidebar` | `docs/plans/one-shell-sidebar.md`, `src/lib/shell-sidebar/resolve-shell-sidebar.ts` | Built; verifying headless/live · Issue #348 |
| 114 | Merge Document and Code tabs into one Document app | ✨ Active | P1 | yes | `agent/document-code-merge` | `.agents/notes/plans/document-code-merge.md` | Built merge-pending: code mode in Document, legacy editor tab/pin/start migrate, per-file code tabs unchanged · Issue #226 |
| 97 | Login flow production polish — confirm password, strength meter, 2FA (TOTP/passkey) plan | ✨ Active | P1 | yes | login agent | Better Auth, zxcvbn | Built `agent/login-polish` `f521fd38`: confirm password, zxcvbn meter, TOTP sign-in + enrollment; passkey plan/merge pending · Issue #214 |
| 98 | Remove special-case Percy implementation — app is for anyone | ✨ Active | P1 | yes | `agent/assistant-generalise` | Chat/bridge/owner-only surfaces | Built `agent/assistant-generalise` `f6b6b8d1`: assistant kind/router, configurable name/bridge/owner; merge-pending PR into dev · Issue #215 |
| 99 | Audit: places app is not designed for anyone (hardcoded Patrik/Percy/Mac/tailnet/account/paths, single-user) | ✨ Active | P1 | yes | `agent/anyone-audit` | Audit doc + PLAN queue | Audit done `682aecef`; programme is #102 · Issue #216 |
| 100 | Setup modal + panel menu + Settings menu/shortcut chips redesign; Setup readability fix (unreadable 23:13) | ✨ Active | P1 | yes | `agent/setup-panel-redesign`, `agent/settings-menu-chips` | Screenshots in pwtest | Built merge-pending; readability + cut-outer-card fix is #107 · Issue #217 |
| 101 | Location selector icon right of label + position setting (Annie relay) | ✨ Active | P2 | yes | `agent/selection-icon-position` | `00673e93`, `general.locationSwitcherIconPosition` | Built merge-pending; default right, left setting · Issue #254 |
| 102 | Anyone programme implementation (from #99 audit): per-user workspace/data/SSH/MCP, admin roles/invite/transfer (not first-user-owner), parameterised ops/deployment origin, locale/region/timezone, generic fixtures | 📦 Backlog | P1 | no | — | `agent/anyone-audit`, `docs/ANYONE-AUDIT.md` | Audit done `682aecef` (Percy 219 hits, shared filesystem, hardcoded paths/hosts); small generic defaults fixed on branch; programme not started · Issue #275 |
| 103 | CI green, then required status checks on dev/main; report first CI result | 🚨 Urgent | P1 | yes | CI agent | `.github/workflows/ci.yml` | CI Verify currently red, so no required checks yet (would block all merges); first result still unreported · Issue #202 |
| 104 | Sustainable GitHub push auth for VM (every commit straight to GitHub) | 🚨 Urgent | P0 | yes | push agent | Mac-bundle route (interim) | VM git/gh unauthenticated, pushes fail `could not read Username`; interim bundle via Mac authenticated gh · Issue #349 |
| 105 | Confirm dev/main interpretation: dev = integration PR-merge-only, main = promotion PR only (vs literal dev only pushed from main) | 🙋 Decisions | P1 | no | — | #90, #2 | Implemented that way; Patrik not yet confirmed/reversed · Issue #320 |
| 106 | Annie standards applicability: OLED grayscale/no-purple defaults, mobile-first one-tree, event ledger, fail-closed, provenance; coordination role; Dockflow = ratified target; import life/school or touch frozen/private-agents | 🙋 Decisions | P1 | no | — | #63, Annie connection | Relayed redesigns built (#100/#101); standards adoption unconfirmed; Percy asked coordination confirm 22:30, unanswered · Issue #321 |
| 107 | Setup: cut outer card entirely, flat spacious list, much less text together | ✨ Active | P1 | yes | `agent/annie-rows107-110` | `src/components/SetupChecklist.tsx`, `src/components/SetupStatusElement.tsx`, `tests/unit/setup-checklist-style.test.ts` | Built in rows107/110 PR into dev: flat list, no card surface/vars, dialog heading deduped, geometry theme vars; live-view verification pending · Issue #219 |
| 108 | Merge-artefact gate + autonomy slices landing (hotspot/flaky/evidence/metrics/merge-forecast/failure-recovery) | 🔀 Integration | P1 | no | — | `agent/autonomy-merge-artefacts` + autonomy stack | Built merge-pending; fused whats-new/i18n/settings recurring root cause · Issue #311 |
| 107 | Setup: cut outer card entirely, flat spacious list, much less text together | ✨ Active | P1 | yes | Setup simplify agent | #100 | Patrik 23:14–23:15: ugly nested card, unreadable, too much text; screenshot verify · Issue #219 |
| 108 | Merge-artefact gate + autonomy slices landing (hotspot/flaky/evidence/metrics/merge-forecast/failure-recovery) | 🔀 Integration | P1 | yes | `agent/annie-merge-artefacts` | `scripts/merge-artefacts.ts` | Gate hardened (dir-symlink crash, single-line + bare-title whats-new fusions); whats-new split 378 entries, illustrator-smoke + settings-defaults fusions fixed; PR pending · Issue #311 |
| 109 | museic verify on iPhone (background/lock/swipe) + free-team signing expiry renewal | ✨ Active | P2 | no | — | `~/workspace/projects/museic`, #78 | Installed v0.1.0; behaviour unverified; 7-day expiry · Issue #253 |
| 110 | Public repo licence file + README/contributing + PR/issue templates (PR rules update everything) | 📦 Backlog | P1 | no | `agent/annie-rows107-110` | `.github/pull_request_template.md`, `.github/ISSUE_TEMPLATE/`, `README.md` | Templates + README Contributing built in rows107/110 PR; NO licence added — licence choice pending Patrik · Issue #276 |
| 111 | Tauri desktop build/signing/distribution (Mac build, native app in multipackage plan) | 📦 Backlog | P2 | no | — | `src-tauri/`, #91 | Scaffold only; no Rust on VM, builds on Mac · Issue #294 |
| 112 | Load management: keep max capacity without making live client unusable (load 37–70 caused 504s/headless timeouts) | 🛠️ Infra | P1 | yes | — | slot allocator, heavy-gate max 2 | Standing tension: Patrik keep-at-max vs usable client · Issue #336 |
| 125 | Form follows function. — add everywhere (soul, agents, memory, repo rules) | ✅ Done | — | no | `agent/form-follows-function` | `.agents/AGENTS.md`, nested `AGENTS.md`, `.agents/requests/2026-12-28.md` | Patrik 2026-12-28 01:31; exact line in root + nested agent rules |
| 151 | Document parity slice 19 — §19 Keyboard Shortcuts (catalogue, custom assignments per template, conflicts, mac equivalents, editor handlers) | ✨ Active | P2 | yes | `agent/document-parity-slice19` | `.agents/notes/parity/document.md`, `.agents/notes/plans/document-keyboard-shortcuts.md` | Built merge-pending via PR into dev; parity 467 checked / 322 open; unit 10/10 · Issue #350 |
| 114 | CI smokes throw without `DATABASE_URL` (auth constructed at import) | ✨ Active | P1 | yes | `agent/annie-ci-db-env` | `src/server/auth.ts`, `tests/unit/lazy-auth.test.ts` | Lazy `getAuth()` built; server fail-fast kept; mcp+cad-solver smokes + unit pass without `DATABASE_URL`; full tsc OOM under load, scoped tsc pass · Issue #351 |
| 126 | CI auto-rebase dev branches via bot push + Biome formatting bot push — conflict-free rebase, force-with-lease, conflicts label/comment, skip drafts/no-auto-update | 🛠️ Infra | P0 | yes | `agent/ci-auto-rebase-format` | `.github/workflows/update-branches.yml`, `scripts/update-pr-branches.ts`, `.agents/notes/plans/ci-up-to-date-branches.md` | Patrik 2026-12-28 01:40; implemented, landing via PR into dev · Issue #352 |
| 152 | Document parity slice 20 — §20 Macros/VBA (declarative sandboxed macros, recorder, organizer, Trust Center, auto macros, .docm preservation plan) | ✨ Active | P2 | yes | `agent/document-parity-slice20` | `.agents/notes/parity/document.md`, `.agents/notes/plans/document-macros.md` | Built merge-pending via PR into dev (stacked on slice19 #107); parity 477 checked / 312 open; unit 10/10 · Issue #353 |
| 153 | Document parity slice 21 — §21 Collaboration/Co-authoring (presence, caret flags, OT, locks, share permissions, offline queue, activity, check-out, own-undo) | ✨ Active | P2 | yes | `agent/document-parity-slice21` | `.agents/notes/parity/document.md`, `.agents/notes/plans/document-collaboration.md` | Built merge-pending via PR into dev (stacked on slice20 #110); parity 491 checked / 298 open; unit 15/15 · Issue #354 |
| 154 | Document parity slice 22 — §22 File Formats & Round-Trip Fidelity (format registry, content sniffing, compatibility checker, fidelity matrix, txt encodings, clipboard preference) | ✨ Active | P2 | yes | `agent/document-parity-slice22` | `.agents/notes/parity/document.md`, `.agents/notes/plans/document-file-formats.md` | Built merge-pending via PR into dev (stacked on slice21 #119); parity 495 checked / 294 open; unit 17/17 · Issue #355 |
| 155 | Document parity slice 23 — §23 Core Editing Engine (special chars, formatting marks, AutoFormat, smart tags, click-and-type, selection readout, undo semantics, Word-rule count, bidi caret, IME, squiggles) | ✨ Active | P2 | yes | `agent/document-parity-slice23` | `.agents/notes/parity/document.md`, `src/lib/document/core-editing.ts` | Built merge-pending via PR into dev (stacked on slice22); parity 507 checked / 282 open; unit 8/8 · Issue #356 |
| 156 | Document parity slice 24 — §24 Verification (fixture corpus §1–§24, docx round-trip XML diff, visual page diff, named-verification gate, regression selection) | ✨ Active | P2 | yes | `agent/document-parity-slice24` | `.agents/notes/parity/document.md`, `.agents/notes/plans/document-verification.md`, `scripts/document-verification.ts` | Built merge-pending via PR into dev (stacked on slice23); parity 512 checked / 277 open; unit 14/14; verification script PASS 24/24 fixtures · Issue #357 |
| 157 | Document parity slice 25 — §1 File/Backstage (recent, open modes, AutoRecover, versions, properties, Inspect, mark final, templates, PDF options, Tell Me) | ✨ Active | P2 | yes | `agent/document-parity-slice25` | `.agents/notes/parity/document.md`, `.agents/notes/plans/document-backstage.md`, `src/lib/document/backstage.ts` | Built merge-pending via PR into dev (stacked on slice24); parity 535 checked / 254 open; unit 16/16 · Issue #358 |
| 158 | Document parity slice 26 — §9 Review session (proofing scopes/actions, language detect, exclude dictionary, confused words, change navigation, compare settle/source panes, protection gate, read-aloud, glossary translate) | ✨ Active | P2 | yes | `agent/document-parity-slice26` | `.agents/notes/parity/document.md`, `.agents/notes/plans/document-review-session.md`, `src/lib/document/review-session.ts` | Built merge-pending via PR into dev (stacked on slice25); parity 546 checked / 243 open; unit 8/8 · Issue #359 |
