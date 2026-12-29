# Golden eval runs

Append-only record of `.agents/notes/requirements/golden-tasks.md` runs, written by
`bun .dev/scripts/golden-eval.ts <results.json> --append`. Run on
model/prompt/AGENTS.md change; regression = any must-not-do failure
or total drop >10% vs the previous run. Protocol and rubric:
`.agents/notes/requirements/golden-tasks.md`.
