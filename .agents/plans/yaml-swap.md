# YAML swap (Decision: "swap all the json files to yaml")

## Contract

- Every Dockflow-owned JSON file in the repo becomes YAML (`.yaml`):
  `profiles/*/*.yaml` (56), `settings.yaml`, the ratchet/baseline files,
  `flaky-quarantine.yaml`, `.dev/tests/acceptance/manifest.yaml`.
  67 of 75 tracked JSON files convert; conversion is scripted and each
  file round-trips deep-equal to its JSON original before the JSON is
  deleted.
- Tool-mandated JSON stays JSON because the owning tool reads no YAML:
  `package.json` (Bun/npm), `tsconfig.json` (TypeScript), `biome.json`
  (Biome), `components.json` (shadcn), `renovate.json` (Renovate), `knip.json`
  (knip: JSON/JSONC/JS/TS config only),
  `apps/native/tauri.conf.json` + `apps/native/capabilities/default.json`
  (Tauri; JSON/JSON5/TOML only). These eight are the documented remainder.
- Dependency: `yaml` (eemeli/yaml 2.9.1, already in the tree via knip,
  promoted to a direct dependency). Chosen over `js-yaml` (older, YAML 1.1
  booleans) and `Bun.YAML` (server/scripts only; profile and settings
  documents load in the browser bundle). One parser everywhere:
  client, server, scripts, tests.
- Loading: documents import as raw text (Rsbuild `asset/source` rule for
  `*.yaml`; Bun imports pre-parsed) through `packages/lib/src/parse-yaml.ts` (`@dockflow/lib/parse-yaml`;
  the client path is a re-export shim);
  writing goes through `packages/lib/src/stringify-yaml.ts`. Scripts that read or
  rewrite baselines use the same two helpers.
- User profile folders mirror to `data/profiles/<user>/<id>/*.yaml`;
  export produces `.yaml` files; import accepts `.yaml` and legacy `.json`
  folder files (existing user exports keep working), plus the foreign
  theme formats (VS Code/Windows Terminal JSON, `.theme`, `.itermcolors`)
  unchanged.
- Interchange formats stay as their ecosystems define them: VS Code
  `keybindings.json`/`settings.json` editors, theme/keychain/document
  export downloads, API payloads, and JSONB columns are data interchange,
  not repo files, and keep JSON.
