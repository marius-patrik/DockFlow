# Dockflow Game Development — Capability Plan <!-- req:game-dev-0001 -->

Preserved contract detail (former plan: game-dev.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:game-dev-0002 -->

Status: plan only, deferred (PLAN DECISIONS rows 144-151, Issue #302). No engine build authorised; decisions D1-D8 pending maintainer approval. Parity: `.agents/requirements/game.md`. <!-- req:game-dev-0003 -->
Date: 2026-12-28

## 1. Principle <!-- req:game-dev-0004 -->

Dockflow should be **fully capable of game development without becoming a <!-- req:game-dev-0005 -->
monolithic game engine**.

That means Dockflow is the complete development environment around a game: <!-- req:game-dev-0006 -->

- project, scene, asset, code, art, audio, animation, level, UI, data, <!-- req:game-dev-0007 -->
  localisation, testing, profiling, build and publishing workflows;
- a small, replaceable **runtime contract** a game project can use; <!-- req:game-dev-0008 -->
- first-class import/export and launch/debug integration for external <!-- req:game-dev-0009 -->
  engines/runtimes where they are genuinely better;
- no attempt to clone Unity/Unreal/Godot wholesale, and no proprietary <!-- req:game-dev-0010 -->
  scene format that traps a project inside Dockflow.

A user should be able to start, build, playtest, profile and ship a real <!-- req:game-dev-0011 -->
2D or 3D game from Dockflow. They should also be able to take the same
project assets/code to Godot, Unity, Unreal, Bevy or plain web tooling
without a rescue operation.

## 2. What Dockflow already has <!-- req:game-dev-0012 -->

Verified in the current checkout (`dev`, 2026-12-28): <!-- req:game-dev-0013 -->

<!-- req:game-dev-0014 -->

| Capability | Existing base | Game-dev use |
|---|---|---|
| 3D scene/render | `three`, `@react-three/fiber`, `@react-three/drei`, `plugins/3d/components/BlenderPanel.tsx` | viewport, play-in-editor, scene preview | <!-- req:game-dev-0117 -->
| 3D modelling | `packages/client/src/lib/blender/*`: mesh operators, sculpt, UV, materials, shader nodes, geometry nodes | props, characters, environments | <!-- req:game-dev-0118 -->
| Rig/animation | armature, constraints, animation, particles, physics modules | skeletal animation, VFX, simulation authoring | <!-- req:game-dev-0119 -->
| 3D interchange | `export-gltf.ts`, `import-gltf.ts` | canonical runtime asset format | <!-- req:game-dev-0120 -->
| 2D physics | `matter-js` (+ types) | 2D rigid bodies/colliders prototype path | <!-- req:game-dev-0121 -->
| 2D art | Image + Vector panels, sharp server-side | sprites, textures, UI art, atlases | <!-- req:game-dev-0122 -->
| Audio | Music panel, creation/analysis tooling | music, SFX editing, mixing, loops | <!-- req:game-dev-0123 -->
| Video | Video panel, ffmpeg-class pipeline | cutscenes, trailers, capture | <!-- req:game-dev-0124 -->
| Code | Document/Code app, Monaco, LSP, Problems | gameplay scripting, shaders, tools | <!-- req:game-dev-0125 -->
| Level/data design | Sheet, Database, Diagram | balance tables, dialogue graphs, quest/state graphs | <!-- req:game-dev-0126 -->
| Project infra | Explorer, Source Control, Repository, Terminal, Remote, Browser | git, builds, CI, device/remote testing | <!-- req:game-dev-0127 -->
| Automation | tRPC API auto-projected to MCP | agents/scripts can create scenes, assets, builds | <!-- req:game-dev-0128 -->
| Persistence | PostgreSQL + per-account settings, files on disk | project metadata, collaboration, cloud saves | <!-- req:game-dev-0129 -->
| Desktop shell | Tauri | desktop export target and native file/device access | <!-- req:game-dev-0130 -->
| Customisation | resource packs: languages/layouts/profiles/icons/themes | editor layouts, game UI themes, localisation packs | <!-- req:game-dev-0131 -->

Conclusion: the missing piece is **not** another renderer or modelling <!-- req:game-dev-0015 -->
suite. It is the connective tissue: project model, scene/entity model,
runtime loop contract, asset pipeline, play/debug loop, and export.

## 3. Product shape <!-- req:game-dev-0016 -->

One new app surface, working name **Game**, plus contributions into <!-- req:game-dev-0017 -->
existing apps. No secondary header; tools in the titlebar per Dockflow
rules; everything below also exposed through tRPC → MCP.

Game app modes (titlebar switch, like Document/Code): <!-- req:game-dev-0018 -->

1. **Project** — overview, targets, scenes, build profiles, recent <!-- req:game-dev-0019 -->
   playtests, dependency/runtime status.
2. **Scene** — hierarchy, viewport (2D/3D), inspector, gizmos, <!-- req:game-dev-0020 -->
   play/pause/step, prefab instances.
3. **Assets** — import settings, atlas/texture/audio/mesh pipeline, <!-- req:game-dev-0021 -->
   dependency graph, unused/oversized warnings.
4. **Animation** — clips, state machines, blend trees, timeline events <!-- req:game-dev-0022 -->
   (reusing Slide/Video timeline mechanisms, not a new timeline engine).
5. **UI** — HUD/menus as declarative layout documents (same schema family <!-- req:game-dev-0023 -->
   as shell layout), data binding, localisation preview.
6. **Build** — targets, export presets, logs, artefacts, publish checks. <!-- req:game-dev-0024 -->

Existing apps remain the editors: Image/Vector for sprites, 3D for <!-- req:game-dev-0025 -->
models, Music for audio, Document/Code for scripts, Sheet/Database for
game data, Diagram for dialogue/quest graphs. The Game app links to them
in context instead of duplicating them.

## 4. Project and data model <!-- req:game-dev-0026 -->

Plain files in the user's project folder are canonical. PostgreSQL stores <!-- req:game-dev-0027 -->
account/collaboration/index data, never the only copy of a game.

<!-- req:game-dev-0028 -->

```text
my-game/
  game.yaml                 # project manifest (name, runtime, targets)
  scenes/*.scene.yaml       # entity/component documents
  prefabs/*.prefab.yaml
  assets/                   # source assets, untouched
  assets.meta/*.yaml        # import settings per asset (stable GUIDs)
  .dev/scripts/                  # TypeScript gameplay/tool code
  data/                     # tables, dialogue, quests (YAML/CSV/SQLite)
  resourcepacks/<pack>/     # languages, themes, icons, UI layouts
  build/                    # generated, gitignored
```

Rules: <!-- req:game-dev-0029 -->

- YAML for authored documents (consistent with the JSON→YAML move); <!-- req:game-dev-0030 -->
  binary/large assets stay binary; generated caches are disposable.
- Stable GUID per asset/scene/entity; renames never break references. <!-- req:game-dev-0031 -->
- Scene = entities + components, diff-friendly, merge-friendly, <!-- req:game-dev-0032 -->
  one entity per block, sorted keys, no generated noise.
- Prefabs are scene fragments with override records, not copies. <!-- req:game-dev-0033 -->
- Schema-versioned documents with migrations, same discipline as the <!-- req:game-dev-0034 -->
  database design work.
- Git-first: text formats, `.gitattributes` guidance, LFS detection and <!-- req:game-dev-0035 -->
  warnings for large binaries, no lock-in server required.

## 5. Runtime contract (the only "engine" part) <!-- req:game-dev-0036 -->

A small runtime library shipped **into the game project** (source, not a <!-- req:game-dev-0037 -->
black box), implementing:

- fixed-timestep simulation + interpolated render loop; <!-- req:game-dev-0038 -->
- entity/component store (ECS-lite: typed component arrays, queries, <!-- req:game-dev-0039 -->
  systems as plain functions; no reflection magic);
- scene loading from the YAML documents above (compiled to a compact <!-- req:game-dev-0040 -->
  binary/JSON pack at export);
- input action map (keyboard/mouse/gamepad/touch, rebinding, <!-- req:game-dev-0041 -->
  localisation of prompts);
- asset loader with streaming, refcounting, hot reload in dev; <!-- req:game-dev-0042 -->
- 2D renderer path (sprites, tilemaps, particles, text) and 3D path <!-- req:game-dev-0043 -->
  (Three.js scene graph driven from the same entity model);
- animation playback: clips, state machine, blend, events; <!-- req:game-dev-0044 -->
- physics adapter interface (see §7); <!-- req:game-dev-0045 -->
- audio mixer: buses, ducking, spatialisation, music states; <!-- req:game-dev-0046 -->
- UI runtime rendering the declarative layout documents; <!-- req:game-dev-0047 -->
- save games: versioned, checksummed, cloud-sync optional; <!-- req:game-dev-0048 -->
- deterministic mode: seeded RNG, fixed step, input recording/replay <!-- req:game-dev-0049 -->
  for tests and bug reports.

The runtime is a **library the game owns**. Dockflow can regenerate or <!-- req:game-dev-0050 -->
upgrade it, but a shipped game never phones home to Dockflow.

External runtimes plug into the same project model via adapters: <!-- req:game-dev-0051 -->
export scenes/assets and launch/debug Godot/Unity/Unreal/Bevy projects,
round-tripping assets (glTF, PNG/WAV, YAML data) rather than scenes
where formats are proprietary.

## 6. Scripting <!-- req:game-dev-0052 -->

- **TypeScript first**: scripts are ordinary TS modules with generated <!-- req:game-dev-0053 -->
  component typings, Monaco + LSP, hot reload, source-mapped errors
  surfaced in Problems, debugger breakpoints in play mode.
- **Visual scripting**: node graph reusing Diagram/geometry-node <!-- req:game-dev-0054 -->
  mechanisms, compiling to readable TypeScript (never a separate
  interpreted black box). Round-trip: generated code is marked and
  regenerable; hand edits fork it into a normal script.
- Data-driven design: Sheet/Database tables compile to typed data <!-- req:game-dev-0055 -->
  modules; dialogue/quest graphs compile to state machines.
- Later, only if demanded: Lua (modding), C#/Rust via external engine <!-- req:game-dev-0056 -->
  adapters. No second first-party language at launch.

## 7. Physics, navigation, AI <!-- req:game-dev-0057 -->

- 2D: Matter.js is already a dependency; evaluate against Rapier 2D <!-- req:game-dev-0058 -->
  (determinism, performance, WASM size) before committing — dependency
  decision for the maintainer (§12).
- 3D: adapter interface first; candidate Rapier 3D (WASM, deterministic <!-- req:game-dev-0059 -->
  options) vs Cannon-es (pure JS, simpler) vs Ammo/Bullet (capable,
  heavy). No hand-rolled physics engine.
- Character controller, raycasts, triggers, joints, sleeping, CCD <!-- req:game-dev-0060 -->
  options, physics materials, layers/masks.
- Navigation: navmesh generation from scene geometry (candidate: <!-- req:game-dev-0061 -->
  recast-navigation-js), pathfinding, avoidance, off-mesh links.
- AI: behaviour trees + state machines as Diagram graphs compiling to <!-- req:game-dev-0062 -->
  TS; perception/steering helpers in the runtime library.

## 8. Asset pipeline <!-- req:game-dev-0063 -->

- Importers: glTF/GLB (canonical 3D), FBX/OBJ via conversion, PNG/JPEG/ <!-- req:game-dev-0064 -->
  WebP/AVIF, SVG rasterisation, WAV/FLAC/MP3/OGG, Tiled/LDtk tilemaps,
  Spine/DragonBones-style 2D skeletal data, fonts (subset + atlas).
- Per-asset import settings in YAML: texture compression per target <!-- req:game-dev-0065 -->
  (KTX2/Basis candidate), mipmaps, atlas packing, audio compression,
  mesh LOD/decimation, animation compression, pivot/origin rules.
- Dependency graph + incremental rebuild; content-hash caching; <!-- req:game-dev-0066 -->
  server-side processing per Dockflow architecture, client previews.
- Validation gates: missing references, oversized textures, uncompressed <!-- req:game-dev-0067 -->
  audio, non-power-of-two where it matters, licence/attribution file
  generation for third-party assets.
- Sprite/tilemap editor surface: atlas slicing, 9-slice, tile painting <!-- req:game-dev-0068 -->
  with autotiling rules, collision shapes per tile.

## 9. Play, debug, profile <!-- req:game-dev-0069 -->

- Play-in-editor: same runtime, hot reload of .dev/scripts/assets/scenes, <!-- req:game-dev-0070 -->
  pause/step/slow-motion, entity inspector live-editing.
- Standalone play window + device/remote play via Remote hosts. <!-- req:game-dev-0071 -->
- Profiler: frame time breakdown (sim/render/physics/audio/UI), draw <!-- req:game-dev-0072 -->
  calls, memory, asset residency; budgets with warnings, matching
  Dockflow's performance-budget culture.
- Deterministic replay: record inputs + seed, replay headlessly in CI, <!-- req:game-dev-0073 -->
  assert state hashes; screenshot regression for scenes/UI.
- Crash/error reporting hooks in exported builds (opt-in, self-hostable). <!-- req:game-dev-0074 -->

## 10. Multiplayer and online (later slice) <!-- req:game-dev-0075 -->

- Transport adapter (WebSocket/WebRTC), authoritative-server and <!-- req:game-dev-0076 -->
  peer-to-peer templates, state replication from the component model,
  rollback only if a real game needs it.
- Accounts/saves/leaderboards via Dockflow server + PostgreSQL, <!-- req:game-dev-0077 -->
  self-hostable; no mandatory cloud.
- Anti-cheat honesty: client trust limits documented, server validation <!-- req:game-dev-0078 -->
  templates for economy/inventory.

## 11. Export and publishing <!-- req:game-dev-0079 -->

Targets in order: **web** (static bundle, itch.io-ready), **desktop** <!-- req:game-dev-0080 -->
(Tauri wrapper, Windows/macOS/Linux), **mobile** (Tauri/Capacitor-class
wrapper, store signing guidance), consoles only via external engine
adapters (certification reality, stated plainly).

- Export presets per target: resolution, compression, asset variants, <!-- req:game-dev-0081 -->
  icon/splash from resource packs, version = commit-count rule.
- Release pipeline reuses Dockflow's: signed artefacts, checksums, <!-- req:game-dev-0082 -->
  changelog/what's-new generation, GitHub releases.
- Store metadata editor: descriptions, screenshots capture from play <!-- req:game-dev-0083 -->
  mode, localisation from resource packs.

## 12. Decisions for the maintainer (dependency discussion, per standing rule) <!-- req:game-dev-0084 -->

Recommended defaults first; nothing installed before these are picked. <!-- req:game-dev-0085 -->

- **D1 Runtime base**: (a) Three.js + own ECS-lite library — recommended, <!-- req:game-dev-0086 -->
  already a dependency, web-first, full control; (b) Babylon.js —
  batteries included, second renderer to maintain; (c) PlayCanvas —
  editor-centric, overlaps Dockflow itself; (d) Godot adapter only —
  no first-party runtime, less "capable" inside Dockflow.
- **D2 2D rendering**: (a) Three.js orthographic/sprites — one renderer; <!-- req:game-dev-0087 -->
  (b) PixiJS — best-in-class 2D, second renderer; (c) Phaser — whole
  framework, fights the project model.
- **D3 Physics**: Matter (have it) vs Rapier 2D+3D (one family, <!-- req:game-dev-0088 -->
  deterministic, WASM) vs Cannon-es. Recommendation: Rapier behind the
  adapter, Matter kept for existing 3D-panel simulation.
- **D4 Scripting**: TypeScript only at launch (recommended) vs +Lua <!-- req:game-dev-0089 -->
  modding from day one.
- **D5 Scene format**: YAML authored + compiled pack (recommended) vs <!-- req:game-dev-0090 -->
  JSON vs binary-first.
- **D6 Visual scripting**: compile-to-TS (recommended) vs interpreter. <!-- req:game-dev-0091 -->
- **D7 Multiplayer**: defer (recommended) vs template in slice 1. <!-- req:game-dev-0092 -->
- **D8 Name**: Game app vs Studio vs Engine (avoid "Engine" — it <!-- req:game-dev-0093 -->
  promises the monolith we are not building).

## 13. Slices (after landing/cleanup, in order) <!-- req:game-dev-0094 -->

0. Contracts: project/scene/prefab YAML schemas, GUIDs, runtime API, <!-- req:game-dev-0095 -->
   parity checklist (~180 boxes across §§3–11), decisions D1–D8.
1. Project create/open, manifest, asset import + metadata, Game app <!-- req:game-dev-0096 -->
   shell with Project/Assets modes.
2. Scene editor: hierarchy, inspector, 2D+3D viewport, gizmos, prefabs. <!-- req:game-dev-0097 -->
3. Runtime library v1: loop, ECS-lite, input, 2D sprites/tilemaps, <!-- req:game-dev-0098 -->
   audio mixer, play-in-editor with hot reload.
4. Scripting: TS components, typings, debugger, Problems integration. <!-- req:game-dev-0099 -->
5. 3D path: glTF scenes, materials/lighting from 3D panel, animation <!-- req:game-dev-0100 -->
   state machines, cameras.
6. Physics + character controller + navigation. <!-- req:game-dev-0101 -->
7. UI/HUD declarative layouts, localisation, accessibility (remapping, <!-- req:game-dev-0102 -->
   subtitles, colour-blind modes, reduced motion).
8. Asset pipeline depth: atlases, KTX2, LODs, validation gates. <!-- req:game-dev-0103 -->
9. Visual scripting compile-to-TS; dialogue/quest graphs. <!-- req:game-dev-0104 -->
10. Profiling, deterministic replay, CI playtests, screenshot regression. <!-- req:game-dev-0105 -->
11. Export: web + desktop presets, release pipeline, store metadata. <!-- req:game-dev-0106 -->
12. External engine adapters (Godot first), multiplayer templates, <!-- req:game-dev-0107 -->
    mobile export.

Each slice: contract first, parity boxes flipped only when verified, <!-- req:game-dev-0108 -->
EN/CS/SK, MCP procedures, docs/PLAN same-change, atomic commits,
PR into `dev` — the usual Dockflow rules.

## 14. Non-goals <!-- req:game-dev-0109 -->

- No Unity/Unreal clone, no proprietary binary scene format. <!-- req:game-dev-0110 -->
- No hand-rolled renderer, physics engine or audio engine. <!-- req:game-dev-0111 -->
- No mandatory Dockflow account/cloud for a shipped game. <!-- req:game-dev-0112 -->
- No console certification promises. <!-- req:game-dev-0113 -->
- No new dependency without the §12 discussion. <!-- req:game-dev-0114 -->

## 15. Acceptance test for "fully capable" <!-- req:game-dev-0115 -->

A small but real game — 2D platformer and 3D third-person scene — <!-- req:game-dev-0116 -->
built end-to-end in Dockflow: art in Image/Vector/3D, music in Music,
levels in Scene mode, scripts in Code, data in Sheet, playtested with
hot reload, profiled, exported to web + desktop, assets round-tripped
to Godot. If that loop is smooth, the capability claim is true.
