# profiles — agent notes

Root rules: [`../../.agents/AGENTS.md`](../../.agents/AGENTS.md) (binding).
This file adds only profile-local gotchas; keep it short.

- A profile is a folder of JSON layers (layout/color/ui-icons/
  file-icons/context-menu/keybindings + `video.json`) over shared
  components — data only, no profile special-case components or
  `if (profile === …)` branches anywhere in `src/`.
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
  bundle (perf budget). New profile = register in `BUILTIN_PROFILES`
  + theme-stack tests.
