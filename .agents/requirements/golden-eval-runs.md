# Golden eval runs <!-- req:golden-eval-runs-0001 -->

Append-only record of `.agents/requirements/golden-tasks.md` runs, written by <!-- req:golden-eval-runs-0002 -->
`bun .dev/scripts/golden-eval.ts <results.json> --append`. Run on
model/prompt/AGENTS.md change; regression = any must-not-do failure
or total drop >10% vs the previous run. Protocol and rubric:
`.agents/requirements/golden-tasks.md`.
