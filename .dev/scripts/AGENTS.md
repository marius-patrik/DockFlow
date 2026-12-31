# scripts — agent notes

Root rules: [`../../../.agents/AGENTS.md`](../../.agents/AGENTS.md) (binding).
This file adds only script-local gotchas; keep it short.

- `.dev/scripts/verify.ts` is the single gate (local = CI); add/change checks there, never duplicate checks in workflow YAML. Editing gates/frozen tests to pass your own change is tier 3 — flag it (root § Verification, § Gates).
- Heavy commands (full typecheck/build/e2e) go through `bun .dev/scripts/heavy-gate.ts -- <cmd>` (max 2 concurrent, plus a load/memory headroom wait via `.dev/scripts/load-aware.ts` — `DOCKFLOW_LOAD_*` env, `DOCKFLOW_LOAD_GATE=0` disables). `bun run typecheck` is sharded+incremental locally — full single-program tsc OOMs under parallel load; CI runs `--full`.
- Integration is serial under the integrator (root § Landing): slice branches batch-merge into `dev` locally, 3-way, one batch at a time from a clean `dev` checkout; union only for append-only files (requests log, what's-new) plus the structured PLAN-table and database-checklist clause merges, never line-dedupe code — split fused entries. Verify the batch once, push `dev`, then confirm CI green + health + live client.
- `bunx` is not on PATH; use `bun x`. Worktrees have no `node_modules`/`.env` — symlink both from main, remove with the worktree. `/tmp` is a small tmpfs; redirect TMPDIR/caches under the workspace for big jobs.
- Smoke membership is derived by `.dev/scripts/smoke-registry.ts` (every `*-smoke.ts` joins automatically; lane/needs/timeout overrides live only there — client-smoke headless, backup-drill manual); the smoke lane runs in a full local verify and, in CI, exactly once inside the app image (`smoke-container` job, required by the `Verify` aggregator in `verify-aggregator.ts`), never repeated on the build-shard runner; a new surface adds its checks to the matching smoke in the same change.
- Client handoff is mechanical: `bun run client:ready <base-url>` with signed-in panel/console/latency evidence exits 1 naming every blocker until the client is ready for owner testing.

## Classification: dev tooling, with host-admin exceptions

`.dev/scripts/` is dev/CI tooling: verify gates and audits, the
`*-smoke.ts` suite, e2e/client evidence, landing/branch/agent
infrastructure, and release/build generators. Nothing under
`packages/client/src/` imports or spawns a path under `.dev/scripts/` (guarded by
`.dev/tests/unit/runtime-files.test.ts`); runtime code the server
spawns as a process lives under `packages/server/src/` and ships in the
server archive (`.dev/scripts/package-server.ts` `RUNTIME_FILES`:
CAD kernel, mock ACP agent).

The exceptions run from a checkout on the serving/self-host
machine, never from the packaged archive: `db-embedded.ts`,
`db-push.ts` and `db-roles.ts` (host scaffold database + RLS role provisioning), `backup.ts`/`restore.ts`
(+ `backup-core.ts`, `backup-drill.ts`), `classify-update.ts`
(host scaffold update classification), `provision-tools.ts`
(host scaffold decoder-binary provisioning into `tools/`), `health-check.ts`
(host scaffold supervisor health probe: 2xx + `ok:true` +
`database:'connected'`, rollback-compatible), `serving-host.ts`
(tailnet proxy derivation + probe CLI for reaching the serving
host from the agent VM, and the e2e seed guard), `ci-seed-e2e.ts`
(explicit operator/CI seeding, `--apply`-guarded), and the admin
`delete-test-accounts.ts`. The packaged server takes
`DATABASE_URL` from its environment; schema push and backup are
checkout/host operations.
