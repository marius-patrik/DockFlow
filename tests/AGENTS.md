# tests — agent notes

Root rules: [`../.agents/AGENTS.md`](../.agents/AGENTS.md) (binding).
This file adds only test-local gotchas; keep it short.

Form follows function.

- `tests/unit/*.test.ts` always run in verify (incl. `--quick`):
  pure libs get a unit test file in the same change; every bug fix
  lands with a regression test; property tests where an invariant
  exists (seeded RNG, replayable).
- `tests/acceptance/` is frozen and hash-pinned, written from spec
  in a separate context; implementer edits are tier 3. New feature
  slices add acceptance cases first.
- Never weaken tests to pass: no added skip/retry/timeout inflation
  (`scripts/ci-classify.ts` detects it in diffs). Flaky quarantine
  needs owner + expiry + issue, count trends to zero.
- Coverage is a ratchet, never a target (`coverage-baseline.yaml`
  floor only rises; scope is files unit tests import).
- Visual baselines (`tests/visual/`) change only via
  `--update --reviewed` after inspecting the frame; blank frames
  are refused as baselines. Run on a quiet tree.
- Test accounts only (`e2e-test@example.com`); never Patrik's
  credentials, never his live data.
