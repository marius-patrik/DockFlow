# scripts — agent notes

Root rules: [`../.agents/AGENTS.md`](../.agents/AGENTS.md) (binding).
This file adds only script-local gotchas; keep it short.

- `scripts/verify.ts` is the single gate (local = CI); add/change
  checks there, never duplicate checks in workflow YAML. Editing
  gates/frozen tests to pass your own change is tier 3 — flag it
  (root § Verification, § Autonomy & gates).
- Heavy commands (full typecheck/build/e2e) go through
  `bun scripts/heavy-gate.ts -- <cmd>` (max 2 concurrent, plus a
  load/memory headroom wait via `scripts/load-aware.ts` —
  `DOCKFLOW_LOAD_*` env, `DOCKFLOW_LOAD_GATE=0` disables).
  `bun run typecheck` is sharded+incremental locally — full
  single-program tsc OOMs under parallel load; CI runs `--full`.
- Integration is serial under the integrator (root § Landing):
  slice branches batch-merge into `dev` locally, 3-way, one batch
  at a time from a clean `dev` checkout; union only for append-only
  files (requests log, what's-new), never line-dedupe code — split
  fused entries. Verify the batch once, push `dev`, then confirm
  CI green + health + live client.
- `bunx` is not on PATH; use `bun x`. Worktrees have no
  `node_modules`/`.env` — symlink both from main, remove with the
  worktree. `/tmp` is a small tmpfs; redirect TMPDIR/caches under
  the workspace for big jobs.
- Smoke scripts (`*-smoke.ts`) run in verify's glob and run the app
  in a container in CI; a new surface adds its checks to the
  matching smoke in the same change.
- Client handoff is mechanical: `bun run client:ready <base-url>`
  with signed-in panel/console/latency evidence exits 1 naming every
  blocker until the client is ready for Patrik testing.
