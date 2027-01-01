# .dev — agent notes

Root rules: [`../.agents/AGENTS.md`](../.agents/AGENTS.md) (binding).
This file adds only layout classification; keep it short.

- `.dev/bootstrap.mjs` — materializes generated config files from
  `../repo.dfconfig` after clone / in release workflows; generated
  files are gitignored and never committed.
- `.dev/tests/` — unit, acceptance and visual tests
  (`.dev/tests/AGENTS.md`).
- `.dev/scripts/` — dev/CI tooling, verify gates, smoke/e2e
  suites, landing/branch/agent infrastructure and release
  generators, plus host-admin exceptions that run from a checkout
  (`.dev/scripts/AGENTS.md`).
- `.dev/explorer/` — exhaustive client explorer (issue #1735):
  registries, generation, oracle, sandbox, live frontier run.
- `.dev/ops/` — deployment from a checkout: host scaffold,
  systemd templates, backup and tunnel (`.dev/ops/README.md`).
  It does not ship in the packaged server archive.
- Runtime code the server spawns lives under `packages/server/src/` and
  ships in the server archive; nothing under `packages/client/src/` imports or
  spawns a path under `.dev/` (guarded by
  `.dev/tests/unit/runtime-files.test.ts`).
