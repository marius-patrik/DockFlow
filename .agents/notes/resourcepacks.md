# Resource packs — notes

Root rules: [`../AGENTS.md`](../AGENTS.md) (binding). Resource packs
are data only: notes about them live here in `.agents/notes/`, never
as an `AGENTS.md` inside `.data/resourcepacks/`. Keep it short.

Form follows function.

- Standalone data folders sit beside the packs in `.data/`:
  `themes/`, `profiles/`, `layouts/`, `icons/file/`, `icons/ui/`,
  `languages/` — same categories as a pack's subfolders, for data
  that is not bundled into a pack.
- A built-in profile is a resource pack: `.data/resourcepacks/<pack>/`
  with subfolders `languages/`, `layouts/`, `profiles/`,
  `icons/file/`, `icons/ui/`, `themes/`. Files are named per pack:
  `<pack>.json` is the default option in each subfolder,
  `<pack>-<option>.json` adds another option (multiple options each).
  `profiles/<pack>.json` is the manifest; context-menu/keybindings/
  video layers sit beside it as `profiles/<pack>-<layer>.json`.
  Data only, no profile special-case components or
  `if (profile === …)` branches anywhere in `packages/client/src/`.
- Resolution: defaults -> stack layers -> user tweaks (diff vs stack
  base); only `THEME_MANAGED_KEYS` may be set by a layer. Manifest
  `extends` stacks parents first (cycle/missing/depth guarded).
- Settings are per profile: switching captures outgoing tweaks,
  resets, applies the stack, restores incoming — tweaks never leak
  across profiles. Preferred-theme/auto-detect keys are profile-meta,
  outside the buckets.
- Exact-match profiles (VS Code, Zed, macOS, Windows, ChatGPT) use
  the upstream product's exact hex/metrics as layer values; the
  upstream product's own customisation options ship as variants.
- Non-default profile layers lazy-load; keep them out of the initial
  bundle (perf budget). New pack = register in `BUILTIN_PROFILES`
  + theme-stack tests. Contract: `.agents/notes/plans/data-folder.md`.
