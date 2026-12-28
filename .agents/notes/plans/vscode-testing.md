# VS Code Testing view (§13) — contract

Slice: test explorer tree + run/debug/profile per node + continuous-run
toggle + coverage/diff models. General mechanism, no profile branches.

- Discovery: `files.search` regex over the workspace, filtered client-side
  to test files; declarations parsed by `src/lib/vscode-testing.ts` (pure).
- Run/debug/profile: builds a shell command per runner (bun/vitest/jest/
  node, user-adjustable + extra args) and sends it to the integrated
  terminal via `dockflow:terminal-run`. Results are read in the terminal;
  the tree does not invent pass/fail state it has not observed.
- Adjustable (persisted prefs): runner, extra args, continuous run +
  debounce, grouping, sort, durations, indent. Icons use the three shared
  size tokens only.
- Pure models for status rollup, `@failed/@passed/@skipped` filter,
  coverage summary, assertion diff, gutter decoration, continuous-run
  decision — unit-tested; gutter/coverage rendering in the editor is the
  follow-up that consumes them.
