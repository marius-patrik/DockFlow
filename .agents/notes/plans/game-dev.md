# Dockflow Game Development — Capability Plan

Status: plan only, deferred (PLAN DECISIONS rows 144-151, Issue #302). No engine build authorised; decisions D1-D8 pending maintainer approval. Parity: `.agents/notes/requirements/game.md`.
Date: 2026-12-28

## 1. Principle

Dockflow should be **fully capable of game development without becoming a
monolithic game engine**.

That means Dockflow is the complete development environment around a game:

- project, scene, asset, code, art, audio, animation, level, UI, data,
  localisation, testing, profiling, build and publishing workflows;
- a small, replaceable **runtime contract** a game project can use;
- first-class import/export and launch/debug integration for external
  engines/runtimes where they are genuinely better;
- no attempt to clone Unity/Unreal/Godot wholesale, and no proprietary
  scene format that traps a project inside Dockflow.

A user should be able to start, build, playtest, profile and ship a real
2D or 3D game from Dockflow. They should also be able to take the same
project assets/code to Godot, Unity, Unreal, Bevy or plain web tooling
without a rescue operation.

## 2. What Dockflow already has

Verified in the current checkout (`dev`, 2026-12-28):

| Capability | Existing base | Game-dev use |
|---|---|---|
| 3D scene/render | `three`, `@react-three/fiber`, `@react-three/drei`, `packages/client/src/panels/BlenderPanel.tsx` | viewport, play-in-editor, scene preview |
| 3D modelling | `packages/client/src/lib/blender/*`: mesh operators, sculpt, UV, materials, shader nodes, geometry nodes | props, characters, environments |
| Rig/animation | armature, constraints, animation, particles, physics modules | skeletal animation, VFX, simulation authoring |
| 3D interchange | `export-gltf.ts`, `import-gltf.ts` | canonical runtime asset format |
| 2D physics | `matter-js` (+ types) | 2D rigid bodies/colliders prototype path |
| 2D art | Image + Vector panels, sharp server-side | sprites, textures, UI art, atlases |
| Audio | Music panel, creation/analysis tooling | music, SFX editing, mixing, loops |
| Video | Video panel, ffmpeg-class pipeline | cutscenes, trailers, capture |
| Code | Document/Code app, Monaco, LSP, Problems | gameplay scripting, shaders, tools |
| Level/data design | Sheet, Database, Diagram | balance tables, dialogue graphs, quest/state graphs |
| Project infra | Explorer, Source Control, Repository, Terminal, Remote, Browser | git, builds, CI, device/remote testing |
| Automation | tRPC API auto-projected to MCP | agents/scripts can create scenes, assets, builds |
| Persistence | PostgreSQL + per-account settings, files on disk | project metadata, collaboration, cloud saves |
| Desktop shell | Tauri | desktop export target and native file/device access |
| Customisation | resource packs: languages/layouts/profiles/icons/themes | editor layouts, game UI themes, localisation packs |

Conclusion: the missing piece is **not** another renderer or modelling
suite. It is the connective tissue: project model, scene/entity model,
runtime loop contract, asset pipeline, play/debug loop, and export.

## 3. Product shape

One new app surface, working name **Game**, plus contributions into
existing apps. No secondary header; tools in the titlebar per Dockflow
rules; everything below also exposed through tRPC → MCP.

Game app modes (titlebar switch, like Document/Code):

1. **Project** — overview, targets, scenes, build profiles, recent
   playtests, dependency/runtime status.
2. **Scene** — hierarchy, viewport (2D/3D), inspector, gizmos,
   play/pause/step, prefab instances.
3. **Assets** — import settings, atlas/texture/audio/mesh pipeline,
   dependency graph, unused/oversized warnings.
4. **Animation** — clips, state machines, blend trees, timeline events
   (reusing Slide/Video timeline mechanisms, not a new timeline engine).
5. **UI** — HUD/menus as declarative layout documents (same schema family
   as shell layout), data binding, localisation preview.
6. **Build** — targets, export presets, logs, artefacts, publish checks.

Existing apps remain the editors: Image/Vector for sprites, 3D for
models, Music for audio, Document/Code for scripts, Sheet/Database for
game data, Diagram for dialogue/quest graphs. The Game app links to them
in context instead of duplicating them.

## 4. Project and data model

Plain files in the user's project folder are canonical. PostgreSQL stores
account/collaboration/index data, never the only copy of a game.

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

Rules:

- YAML for authored documents (consistent with the JSON→YAML move);
  binary/large assets stay binary; generated caches are disposable.
- Stable GUID per asset/scene/entity; renames never break references.
- Scene = entities + components, diff-friendly, merge-friendly,
  one entity per block, sorted keys, no generated noise.
- Prefabs are scene fragments with override records, not copies.
- Schema-versioned documents with migrations, same discipline as the
  database design work.
- Git-first: text formats, `.gitattributes` guidance, LFS detection and
  warnings for large binaries, no lock-in server required.

## 5. Runtime contract (the only "engine" part)

A small runtime library shipped **into the game project** (source, not a
black box), implementing:

- fixed-timestep simulation + interpolated render loop;
- entity/component store (ECS-lite: typed component arrays, queries,
  systems as plain functions; no reflection magic);
- scene loading from the YAML documents above (compiled to a compact
  binary/JSON pack at export);
- input action map (keyboard/mouse/gamepad/touch, rebinding,
  localisation of prompts);
- asset loader with streaming, refcounting, hot reload in dev;
- 2D renderer path (sprites, tilemaps, particles, text) and 3D path
  (Three.js scene graph driven from the same entity model);
- animation playback: clips, state machine, blend, events;
- physics adapter interface (see §7);
- audio mixer: buses, ducking, spatialisation, music states;
- UI runtime rendering the declarative layout documents;
- save games: versioned, checksummed, cloud-sync optional;
- deterministic mode: seeded RNG, fixed step, input recording/replay
  for tests and bug reports.

The runtime is a **library the game owns**. Dockflow can regenerate or
upgrade it, but a shipped game never phones home to Dockflow.

External runtimes plug into the same project model via adapters:
export scenes/assets and launch/debug Godot/Unity/Unreal/Bevy projects,
round-tripping assets (glTF, PNG/WAV, YAML data) rather than scenes
where formats are proprietary.

## 6. Scripting

- **TypeScript first**: scripts are ordinary TS modules with generated
  component typings, Monaco + LSP, hot reload, source-mapped errors
  surfaced in Problems, debugger breakpoints in play mode.
- **Visual scripting**: node graph reusing Diagram/geometry-node
  mechanisms, compiling to readable TypeScript (never a separate
  interpreted black box). Round-trip: generated code is marked and
  regenerable; hand edits fork it into a normal script.
- Data-driven design: Sheet/Database tables compile to typed data
  modules; dialogue/quest graphs compile to state machines.
- Later, only if demanded: Lua (modding), C#/Rust via external engine
  adapters. No second first-party language at launch.

## 7. Physics, navigation, AI

- 2D: Matter.js is already a dependency; evaluate against Rapier 2D
  (determinism, performance, WASM size) before committing — dependency
  decision for the maintainer (§12).
- 3D: adapter interface first; candidate Rapier 3D (WASM, deterministic
  options) vs Cannon-es (pure JS, simpler) vs Ammo/Bullet (capable,
  heavy). No hand-rolled physics engine.
- Character controller, raycasts, triggers, joints, sleeping, CCD
  options, physics materials, layers/masks.
- Navigation: navmesh generation from scene geometry (candidate:
  recast-navigation-js), pathfinding, avoidance, off-mesh links.
- AI: behaviour trees + state machines as Diagram graphs compiling to
  TS; perception/steering helpers in the runtime library.

## 8. Asset pipeline

- Importers: glTF/GLB (canonical 3D), FBX/OBJ via conversion, PNG/JPEG/
  WebP/AVIF, SVG rasterisation, WAV/FLAC/MP3/OGG, Tiled/LDtk tilemaps,
  Spine/DragonBones-style 2D skeletal data, fonts (subset + atlas).
- Per-asset import settings in YAML: texture compression per target
  (KTX2/Basis candidate), mipmaps, atlas packing, audio compression,
  mesh LOD/decimation, animation compression, pivot/origin rules.
- Dependency graph + incremental rebuild; content-hash caching;
  server-side processing per Dockflow architecture, client previews.
- Validation gates: missing references, oversized textures, uncompressed
  audio, non-power-of-two where it matters, licence/attribution file
  generation for third-party assets.
- Sprite/tilemap editor surface: atlas slicing, 9-slice, tile painting
  with autotiling rules, collision shapes per tile.

## 9. Play, debug, profile

- Play-in-editor: same runtime, hot reload of .dev/scripts/assets/scenes,
  pause/step/slow-motion, entity inspector live-editing.
- Standalone play window + device/remote play via Remote hosts.
- Profiler: frame time breakdown (sim/render/physics/audio/UI), draw
  calls, memory, asset residency; budgets with warnings, matching
  Dockflow's performance-budget culture.
- Deterministic replay: record inputs + seed, replay headlessly in CI,
  assert state hashes; screenshot regression for scenes/UI.
- Crash/error reporting hooks in exported builds (opt-in, self-hostable).

## 10. Multiplayer and online (later slice)

- Transport adapter (WebSocket/WebRTC), authoritative-server and
  peer-to-peer templates, state replication from the component model,
  rollback only if a real game needs it.
- Accounts/saves/leaderboards via Dockflow server + PostgreSQL,
  self-hostable; no mandatory cloud.
- Anti-cheat honesty: client trust limits documented, server validation
  templates for economy/inventory.

## 11. Export and publishing

Targets in order: **web** (static bundle, itch.io-ready), **desktop**
(Tauri wrapper, Windows/macOS/Linux), **mobile** (Tauri/Capacitor-class
wrapper, store signing guidance), consoles only via external engine
adapters (certification reality, stated plainly).

- Export presets per target: resolution, compression, asset variants,
  icon/splash from resource packs, version = commit-count rule.
- Release pipeline reuses Dockflow's: signed artefacts, checksums,
  changelog/what's-new generation, GitHub releases.
- Store metadata editor: descriptions, screenshots capture from play
  mode, localisation from resource packs.

## 12. Decisions for the maintainer (dependency discussion, per standing rule)

Recommended defaults first; nothing installed before these are picked.

- **D1 Runtime base**: (a) Three.js + own ECS-lite library — recommended,
  already a dependency, web-first, full control; (b) Babylon.js —
  batteries included, second renderer to maintain; (c) PlayCanvas —
  editor-centric, overlaps Dockflow itself; (d) Godot adapter only —
  no first-party runtime, less "capable" inside Dockflow.
- **D2 2D rendering**: (a) Three.js orthographic/sprites — one renderer;
  (b) PixiJS — best-in-class 2D, second renderer; (c) Phaser — whole
  framework, fights the project model.
- **D3 Physics**: Matter (have it) vs Rapier 2D+3D (one family,
  deterministic, WASM) vs Cannon-es. Recommendation: Rapier behind the
  adapter, Matter kept for existing 3D-panel simulation.
- **D4 Scripting**: TypeScript only at launch (recommended) vs +Lua
  modding from day one.
- **D5 Scene format**: YAML authored + compiled pack (recommended) vs
  JSON vs binary-first.
- **D6 Visual scripting**: compile-to-TS (recommended) vs interpreter.
- **D7 Multiplayer**: defer (recommended) vs template in slice 1.
- **D8 Name**: Game app vs Studio vs Engine (avoid "Engine" — it
  promises the monolith we are not building).

## 13. Slices (after landing/cleanup, in order)

0. Contracts: project/scene/prefab YAML schemas, GUIDs, runtime API,
   parity checklist (~180 boxes across §§3–11), decisions D1–D8.
1. Project create/open, manifest, asset import + metadata, Game app
   shell with Project/Assets modes.
2. Scene editor: hierarchy, inspector, 2D+3D viewport, gizmos, prefabs.
3. Runtime library v1: loop, ECS-lite, input, 2D sprites/tilemaps,
   audio mixer, play-in-editor with hot reload.
4. Scripting: TS components, typings, debugger, Problems integration.
5. 3D path: glTF scenes, materials/lighting from 3D panel, animation
   state machines, cameras.
6. Physics + character controller + navigation.
7. UI/HUD declarative layouts, localisation, accessibility (remapping,
   subtitles, colour-blind modes, reduced motion).
8. Asset pipeline depth: atlases, KTX2, LODs, validation gates.
9. Visual scripting compile-to-TS; dialogue/quest graphs.
10. Profiling, deterministic replay, CI playtests, screenshot regression.
11. Export: web + desktop presets, release pipeline, store metadata.
12. External engine adapters (Godot first), multiplayer templates,
    mobile export.

Each slice: contract first, parity boxes flipped only when verified,
EN/CS/SK, MCP procedures, docs/PLAN same-change, atomic commits,
PR into `dev` — the usual Dockflow rules.

## 14. Non-goals

- No Unity/Unreal clone, no proprietary binary scene format.
- No hand-rolled renderer, physics engine or audio engine.
- No mandatory Dockflow account/cloud for a shipped game.
- No console certification promises.
- No new dependency without the §12 discussion.

## 15. Acceptance test for "fully capable"

A small but real game — 2D platformer and 3D third-person scene —
built end-to-end in Dockflow: art in Image/Vector/3D, music in Music,
levels in Scene mode, scripts in Code, data in Sheet, playtested with
hot reload, profiled, exported to web + desktop, assets round-tripped
to Godot. If that loop is smooth, the capability claim is true.
