# Game Development — Godot + Unity + Unreal (workflow) Parity Checklist

> **Status (2026-12-29): parity deferred.** Freeze until PLAN TODO is zero and the maintainer has tested the client; open boxes below are the BACKLOG inventory, not the current queue. `.agents/PLAN.md` is canonical for sequencing. A box flips only when implemented + verified.

> **Parity = every box checked + verified.** Checked only when working
> end-to-end and verified, not UI-only. Plan:
> `.agents/notes/plans/game-dev.md`. Reference union: Godot (scene/node,
> 2D+3D, export), Unity (prefabs, animation, asset pipeline), Unreal
> (level tools, profiling), Bevy (ECS), Tiled/LDtk (tilemaps).
> Dockflow-native: server-side processing, whole API as MCP,
> ultracustomizable, no profile special cases, EN/CS/SK, anyone-app.
> Status: plan only, decisions D1–D8 pending maintainer approval
> (PLAN DECISIONS, Issue #302); game-dev deferred. No implementation until approved and the freeze lifts.

## 1. Project
- [ ] Create/open project, `game.yaml` manifest, runtime/target selection
- [ ] Project overview: scenes, targets, build profiles, recent playtests
- [ ] Stable GUIDs for assets/scenes/entities; rename-safe references
- [ ] Git-first text formats, LFS detection + large-binary warnings
- [ ] Schema-versioned documents + migrations
- [ ] Resource packs per game: languages, themes, icons, UI layouts

## 2. Scene editor
- [ ] Hierarchy tree, multi-select, search/filter, drag reparent
- [ ] 2D + 3D viewport, gizmos (move/rotate/scale), snapping, cameras
- [ ] Inspector with generated component forms
- [ ] Prefabs: instances, overrides, nested prefabs, apply/revert
- [ ] Tilemap painting, autotiling, collision shapes per tile
- [ ] Lighting/environment editing reusing 3D panel
- [ ] Play/pause/step in editor, live entity inspector

## 3. Runtime contract
- [ ] Fixed-timestep sim + interpolated render loop
- [ ] ECS-lite: typed components, queries, systems as functions
- [ ] Scene loading YAML authored, compiled pack at export
- [ ] Input action map: keyboard/mouse/gamepad/touch, rebinding
- [ ] Asset loader: streaming, refcounting, dev hot reload
- [ ] 2D renderer: sprites, tilemaps, particles, text
- [ ] 3D renderer: Three.js scene graph from entity model
- [ ] Animation: clips, state machine, blend trees, events
- [ ] Audio mixer: buses, ducking, spatialisation, music states
- [ ] Declarative UI/HUD runtime with data binding
- [ ] Save games: versioned, checksummed, optional cloud sync
- [ ] Deterministic mode: seeded RNG, input record/replay

## 4. Scripting
- [ ] TypeScript components, generated typings, Monaco + LSP
- [ ] Hot reload, source-mapped errors in Problems, breakpoints
- [ ] Visual scripting node graph compiling to readable TS
- [ ] Sheet/Database tables compile to typed data modules
- [ ] Dialogue/quest graphs compile to state machines

## 5. Physics, navigation, AI
- [ ] 2D physics behind adapter (Matter vs Rapier, decision D3)
- [ ] 3D physics behind adapter, character controller, raycasts
- [ ] Triggers, joints, sleeping, CCD, materials, layers/masks
- [ ] Navmesh generation, pathfinding, avoidance, off-mesh links
- [ ] Behaviour trees + state machines as graphs compiling to TS

## 6. Asset pipeline
- [ ] Importers: glTF/GLB, FBX/OBJ conversion, images, audio, fonts
- [ ] Tiled/LDtk tilemaps, 2D skeletal data import
- [ ] Per-asset import settings YAML (compression, atlas, LOD)
- [ ] Dependency graph, incremental rebuild, content-hash cache
- [ ] Validation: missing refs, oversized assets, licence file
- [ ] Sprite atlas slicing, 9-slice, pivot/origin rules

## 7. Play, debug, profile
- [ ] Play-in-editor hot reload .dev/scripts/assets/scenes
- [ ] Standalone + remote/device play via Remote hosts
- [ ] Profiler: sim/render/physics/audio/UI, draw calls, memory
- [ ] Deterministic replay headless in CI, state-hash asserts
- [ ] Screenshot regression for scenes/UI
- [ ] Opt-in self-hostable crash reporting in exports

## 8. Export and publishing
- [ ] Web export static bundle (itch.io-ready)
- [ ] Desktop export Tauri win/mac/linux, signing, checksums
- [ ] Mobile export wrapper + store signing guidance
- [ ] Export presets, icon/splash from resource packs
- [ ] Store metadata editor, screenshots from play mode
- [ ] External engine adapters: Godot first, asset round-trip

## 9. Multiplayer (later)
- [ ] Transport adapter WebSocket/WebRTC, auth-server + P2P templates
- [ ] State replication from component model
- [ ] Accounts/saves/leaderboards self-hostable, no mandatory cloud

## 10. Acceptance
- [ ] 2D platformer built end-to-end in Dockflow, exported web+desktop
- [ ] 3D third-person scene built end-to-end, profiled, exported
- [ ] Assets round-tripped to Godot without rescue operation
