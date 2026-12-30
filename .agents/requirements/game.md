# Game Development — Godot + Unity + Unreal (workflow) Parity Checklist <!-- req:game-0001 -->

> **Status (2026-12-29): parity deferred.** Freeze until the TODO issues are zero and the maintainer has tested the client; open boxes below are the BACKLOG inventory, not the current queue. GitHub issues are canonical for sequencing. A box flips only when implemented + verified. <!-- req:game-0002 -->

> **Parity = every box checked + verified.** Checked only when working <!-- req:game-0003 -->
> end-to-end and verified, not UI-only. Plan:
> `.agents/requirements/game-dev.md`. Reference union: Godot (scene/node,
> 2D+3D, export), Unity (prefabs, animation, asset pipeline), Unreal
> (level tools, profiling), Bevy (ECS), Tiled/LDtk (tilemaps).
> Dockflow-native: server-side processing, whole API as MCP,
> ultracustomizable, no profile special cases, EN/CS/SK, anyone-app.
> Status: plan only, decisions D1–D8 pending maintainer approval
> (PLAN DECISIONS, Issue #302); game-dev deferred. No implementation until approved and the freeze lifts.

## 1. Project <!-- req:game-0004 -->
- [ ] Create/open project, `game.yaml` manifest, runtime/target selection <!-- req:game-0005 -->
- [ ] Project overview: scenes, targets, build profiles, recent playtests <!-- req:game-0006 -->
- [ ] Stable GUIDs for assets/scenes/entities; rename-safe references <!-- req:game-0007 -->
- [ ] Git-first text formats, LFS detection + large-binary warnings <!-- req:game-0008 -->
- [ ] Schema-versioned documents + migrations <!-- req:game-0009 -->
- [ ] Resource packs per game: languages, themes, icons, UI layouts <!-- req:game-0010 -->

## 2. Scene editor <!-- req:game-0011 -->
- [ ] Hierarchy tree, multi-select, search/filter, drag reparent <!-- req:game-0012 -->
- [ ] 2D + 3D viewport, gizmos (move/rotate/scale), snapping, cameras <!-- req:game-0013 -->
- [ ] Inspector with generated component forms <!-- req:game-0014 -->
- [ ] Prefabs: instances, overrides, nested prefabs, apply/revert <!-- req:game-0015 -->
- [ ] Tilemap painting, autotiling, collision shapes per tile <!-- req:game-0016 -->
- [ ] Lighting/environment editing reusing 3D panel <!-- req:game-0017 -->
- [ ] Play/pause/step in editor, live entity inspector <!-- req:game-0018 -->

## 3. Runtime contract <!-- req:game-0019 -->
- [ ] Fixed-timestep sim + interpolated render loop <!-- req:game-0020 -->
- [ ] ECS-lite: typed components, queries, systems as functions <!-- req:game-0021 -->
- [ ] Scene loading YAML authored, compiled pack at export <!-- req:game-0022 -->
- [ ] Input action map: keyboard/mouse/gamepad/touch, rebinding <!-- req:game-0023 -->
- [ ] Asset loader: streaming, refcounting, dev hot reload <!-- req:game-0024 -->
- [ ] 2D renderer: sprites, tilemaps, particles, text <!-- req:game-0025 -->
- [ ] 3D renderer: Three.js scene graph from entity model <!-- req:game-0026 -->
- [ ] Animation: clips, state machine, blend trees, events <!-- req:game-0027 -->
- [ ] Audio mixer: buses, ducking, spatialisation, music states <!-- req:game-0028 -->
- [ ] Declarative UI/HUD runtime with data binding <!-- req:game-0029 -->
- [ ] Save games: versioned, checksummed, optional cloud sync <!-- req:game-0030 -->
- [ ] Deterministic mode: seeded RNG, input record/replay <!-- req:game-0031 -->

## 4. Scripting <!-- req:game-0032 -->
- [ ] TypeScript components, generated typings, Monaco + LSP <!-- req:game-0033 -->
- [ ] Hot reload, source-mapped errors in Problems, breakpoints <!-- req:game-0034 -->
- [ ] Visual scripting node graph compiling to readable TS <!-- req:game-0035 -->
- [ ] Sheet/Database tables compile to typed data modules <!-- req:game-0036 -->
- [ ] Dialogue/quest graphs compile to state machines <!-- req:game-0037 -->

## 5. Physics, navigation, AI <!-- req:game-0038 -->
- [ ] 2D physics behind adapter (Matter vs Rapier, decision D3) <!-- req:game-0039 -->
- [ ] 3D physics behind adapter, character controller, raycasts <!-- req:game-0040 -->
- [ ] Triggers, joints, sleeping, CCD, materials, layers/masks <!-- req:game-0041 -->
- [ ] Navmesh generation, pathfinding, avoidance, off-mesh links <!-- req:game-0042 -->
- [ ] Behaviour trees + state machines as graphs compiling to TS <!-- req:game-0043 -->

## 6. Asset pipeline <!-- req:game-0044 -->
- [ ] Importers: glTF/GLB, FBX/OBJ conversion, images, audio, fonts <!-- req:game-0045 -->
- [ ] Tiled/LDtk tilemaps, 2D skeletal data import <!-- req:game-0046 -->
- [ ] Per-asset import settings YAML (compression, atlas, LOD) <!-- req:game-0047 -->
- [ ] Dependency graph, incremental rebuild, content-hash cache <!-- req:game-0048 -->
- [ ] Validation: missing refs, oversized assets, licence file <!-- req:game-0049 -->
- [ ] Sprite atlas slicing, 9-slice, pivot/origin rules <!-- req:game-0050 -->

## 7. Play, debug, profile <!-- req:game-0051 -->
- [ ] Play-in-editor hot reload .dev/scripts/assets/scenes <!-- req:game-0052 -->
- [ ] Standalone + remote/device play via Remote hosts <!-- req:game-0053 -->
- [ ] Profiler: sim/render/physics/audio/UI, draw calls, memory <!-- req:game-0054 -->
- [ ] Deterministic replay headless in CI, state-hash asserts <!-- req:game-0055 -->
- [ ] Screenshot regression for scenes/UI <!-- req:game-0056 -->
- [ ] Opt-in self-hostable crash reporting in exports <!-- req:game-0057 -->

## 8. Export and publishing <!-- req:game-0058 -->
- [ ] Web export static bundle (itch.io-ready) <!-- req:game-0059 -->
- [ ] Desktop export Tauri win/mac/linux, signing, checksums <!-- req:game-0060 -->
- [ ] Mobile export wrapper + store signing guidance <!-- req:game-0061 -->
- [ ] Export presets, icon/splash from resource packs <!-- req:game-0062 -->
- [ ] Store metadata editor, screenshots from play mode <!-- req:game-0063 -->
- [ ] External engine adapters: Godot first, asset round-trip <!-- req:game-0064 -->

## 9. Multiplayer (later) <!-- req:game-0065 -->
- [ ] Transport adapter WebSocket/WebRTC, auth-server + P2P templates <!-- req:game-0066 -->
- [ ] State replication from component model <!-- req:game-0067 -->
- [ ] Accounts/saves/leaderboards self-hostable, no mandatory cloud <!-- req:game-0068 -->

## 10. Acceptance <!-- req:game-0069 -->
- [ ] 2D platformer built end-to-end in Dockflow, exported web+desktop <!-- req:game-0070 -->
- [ ] 3D third-person scene built end-to-end, profiled, exported <!-- req:game-0071 -->
- [ ] Assets round-tripped to Godot without rescue operation <!-- req:game-0072 -->
