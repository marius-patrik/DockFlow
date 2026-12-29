# src/lib — agent notes

Root rules: [`../../.agents/AGENTS.md`](../../.agents/AGENTS.md) (binding).
This file adds only lib-local gotchas; keep it short.

Form follows function.

- Pure engines live here (one function per file, kebab-case filename
  = function name; no `utils/helpers/misc/common`). New pure lib
  gets a unit test in `.dev/tests/unit/` in the same change, property
  tests where an invariant exists.
- Shared lib must not runtime-import server/db/`node:` modules
  (import-boundaries gate in verify; type-only `AppRouter` contract
  is legal; one allowlisted exception in the baseline, shrink-only).
- Junk-tolerant normalisation at every boundary: persisted/legacy/
  imported shapes parse defensively, unknown keys dropped, caps
  honoured — old saves stay valid when fields are added optional.
- `updateSettingsValues` merges into the in-memory snapshot (DEFAULTS
  until `applySettings` runs): persisting during `initLayout`
  through it wipes user settings — merge into
  `loadLocalSettings().values` (see `persistSetting`).
- Dockview: HMR resets module-level api (api on globalThis +
  `ensureLayoutWiring()`); `addFloatingGroup` refuses edge groups —
  float via `floatGroup()` in `layout.ts`; edge `initialSize` is off
  by the collapsed-strip share, follow with exact `setSize`;
  `group.api.boundingBox` is Dockview-root-relative, not viewport.
- Monaco crashes on short hex token colours (`#000`) — normalise.
- i18n: new keys land EN/CS/SK together (parity gate); CS/SK locales
  are lazy-loaded split files — re-home keys when merging old
  branches.
