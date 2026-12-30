# tests — agent notes

Root rules: [`../../../.agents/AGENTS.md`](../../.agents/AGENTS.md) (binding).
This file adds only test-local gotchas; keep it short.

- Positive tests only (root § Verification): assert the exact behaviour/outcome through the real API, never mere absence. Screenshots for any UI change: root § Verification.
- `.dev/tests/unit/*.test.ts` always run in verify (incl. `--quick`): pure libs get a unit test file in the same change; every bug fix lands with a regression test; property tests where an invariant exists (seeded RNG, replayable).
- `.dev/tests/acceptance/` is frozen and hash-pinned, written from spec in a separate context; implementer edits are tier 3. New feature slices add acceptance cases first.
- Never weaken tests to pass: no added skip/retry/tautology in test/smoke files (preflight enforces via `.dev/scripts/ci-classify.ts` on the slice diff; a same-change `flaky-quarantine.yaml` entry is the legal skip path). Flaky quarantine needs owner + expiry + issue, count trends to zero.
- No coverage target (root § Autonomy & gates): tests exist to prove behaviour, not to reach a number.
- Visual snapshots (`.dev/tests/visual/`) change only via `--update --reviewed` after inspecting the frame; blank frames are refused. Run on a quiet tree.
- Test accounts only (`e2e-test@example.com`); never a real user's credentials, never his live data.
