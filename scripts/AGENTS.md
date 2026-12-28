# scripts — agent notes

Root rules: [`../.agents/AGENTS.md`](../.agents/AGENTS.md) (binding).
This file adds only script-local gotchas; keep it short.

Form follows function.

- `scripts/verify.ts` is the single gate (local = CI); add/change
  checks there, never duplicate checks in workflow YAML. Editing
  gates/baselines/frozen tests to pass your own change is tier 3 —
  flag it, baselines only shrink.
- Heavy commands (full typecheck/build/e2e) go through
  `bun scripts/heavy-gate.ts -- <cmd>` (max 2 concurrent, plus a
  load/memory headroom wait via `scripts/load-aware.ts` —
  `DOCKFLOW_LOAD_*` env, `DOCKFLOW_LOAD_GATE=0` disables);
  `bun run typecheck` is sharded+incremental locally (same
  coverage/options, `scripts/typecheck.ts`) — full single-program
  tsc OOMs under parallel load, CI runs `--full`.
- Integration is serial: `bun scripts/merge-queue.ts <branch>`
  (lock, clean-main refusal, fast gates). Expect changelog /
  what's-new union conflicts and fused entries — split them, verify
  build + headless root non-empty + health after merging.
- `bunx` is not on PATH; use `bun x`. Worktrees have no
  `node_modules`/`.env` — symlink both from main, remove with the
  worktree. `/tmp` is a small tmpfs; redirect TMPDIR/caches under
  the workspace for big jobs.
- Smoke scripts (`*-smoke.ts`) run in verify's glob; a new surface
  adds its checks to the matching smoke in the same change.
- Headless tests use test accounts only, never Patrik's credentials.
- Client handoff is mechanical: `bun run client:ready <base-url>`
  with signed-in panel/console/latency evidence exits 1 naming every
  blocker until the client is ready for Patrik testing (TODO row 13).
