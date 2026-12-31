---
title: YAML data format requirements
status: implemented for Dockflow-owned config/data; tool-mandated JSON remains
updated: 2026-12-30
# req:yaml-0001
---

# YAML swap <!-- req:yaml-0002 -->

Converted 2026-12-30 from `.agents/plans/yaml-swap.md` (issue #222, <!-- req:yaml-0003 -->
closed). Decision: swap all the JSON files to YAML.

## Contract <!-- req:yaml-0004 -->

- [x] Every Dockflow-owned JSON file in the repo is YAML (`.yaml`): <!-- req:yaml-0005 -->
  profile layers (`profiles/*/*.yaml` in the original layout; today
  `.data/resourcepacks/<pack>/profiles/*.yaml` — profile, layout,
  color, context-menu, keybindings, file-icons, ui-icons, video),
  `settings.yaml`, the ratchet/baseline files,
  `flaky-quarantine.yaml`, `.dev/tests/acceptance/manifest.yaml`.
  Conversion was scripted and each file round-tripped deep-equal to
  its JSON original before the JSON was deleted (67 of 75 tracked
  JSON files converted at the time).
- Tool-mandated JSON stays JSON because the owning tool reads no <!-- req:yaml-0006 -->
  YAML: `package.json` (Bun/npm), `tsconfig.json` (TypeScript),
  `biome.json` (Biome), `components.json` (shadcn), `renovate.json`
  (Renovate), `knip.json` (knip: JSON/JSONC/JS/TS config only),
  `apps/native/tauri.conf.json` +
  `apps/native/capabilities/default.json` (Tauri; JSON/JSON5/TOML
  only). These are the documented remainder; later tool-mandated
  JSON of the same kind (per-package `package.json`/`tsconfig.json`,
  `biome.type-aware.json`, drizzle migration snapshots under
  `packages/server/src/db/migrations/meta/`, plugin
  `manifest.json`/`manifest.schema.json` as the drop-in contract)
  follows the same rule: the owning tool's format wins.
- [x] Dependency: `yaml` (eemeli/yaml, already in the tree via knip, <!-- req:yaml-0007 -->
  promoted to a direct dependency), chosen over `js-yaml` (older,
  YAML 1.1 booleans) and `Bun.YAML` (server/scripts only; profile
  and settings documents load in the browser bundle). One parser
  everywhere: client, server, scripts, tests.
- [x] Loading: documents import as raw text (Rsbuild `asset/source` <!-- req:yaml-0008 -->
  rule for `*.yaml`; Bun imports pre-parsed) through
  `packages/lib/src/parse-yaml.ts` (`@dockflow/lib/parse-yaml`; the
  client path is a re-export shim); writing goes through
  `packages/lib/src/stringify-yaml.ts`. Scripts that read or rewrite
  baselines use the same two helpers.
- User profile folders mirror to YAML files; export produces <!-- req:yaml-0009 -->
  `.yaml` files; import accepts `.yaml` and legacy `.json` folder
  files (existing user exports keep working), plus the foreign theme
  formats (VS Code/Windows Terminal JSON, `.theme`, `.itermcolors`)
  unchanged.
- Interchange formats stay as their ecosystems define them: VS Code <!-- req:yaml-0010 -->
  `keybindings.json`/`settings.json` editors, theme/keychain/document
  export downloads, API payloads, and JSONB columns are data
  interchange, not repo files, and keep JSON.

## Status note (2026-12-30, code check) <!-- req:yaml-0011 -->

Tracked YAML includes the per-pack profile layers and <!-- req:yaml-0012 -->
`settings.yaml`; tracked JSON outside tool-mandated files includes
the per-kind resourcepack layer files
(`.data/resourcepacks/<pack>/{layouts,themes,icons,profiles}/<pack>*.json`)
beside the YAML profile layers — see [data-server-api.md](data-server-api.md)
for the `.data/` layout contract and its open remainder (canonical
on-disk layer form, owned by multipackage programme #319, pack move
#1066).
