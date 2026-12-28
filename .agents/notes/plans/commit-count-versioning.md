# Commit-count versioning

Patrik 2026-12-27 23:24, after asking how semver resets work: "I dont
want it to I want to always add up to the number of commits".

## Contract

- **Version = `MAJOR.MINOR.<total git commit count>`**, e.g. `0.1.2314`
  at commit 2314. The third number is the global commit count, not a
  patch counter: it increments by exactly one per commit and **never
  resets** — bumping the release line goes `0.1.2314` -> `1.0.2315`,
  never `1.0.0`. Semver-shaped only so package.json/Tauri tooling
  accepts it.
- **MAJOR.MINOR** is the release line in `package.json`, bumped by hand
  when Patrik calls a release. Everything else is automatic.
- **Exact at runtime, never committed:** committing a stamped count
  would self-increment and lag by one, so the count is derived:
  - Client: `rsbuild.config.ts` computes `git rev-list --count HEAD`
    at dev/build start and injects `__DOCKFLOW_APP_VERSION__`;
    `src/lib/help/app-version.ts` (`APP_VERSION`, `APP_COMMIT_COUNT`)
    is the single source for Settings header, Dockflow title bar /
    VS Code status bar element, About and diagnostics
    (`.agents/notes/plans/app-version-display.md`).
  - Server: `src/server/app-version.ts` derives the same count live
    for ACP/LSP/MCP client identities.
  - Merges/promotions restart dev + API, which recomputes the count —
    the displayed version updates on every merge with no manual step.
- **Fallbacks:** no `.git` (packaged source) uses the stamped
  `package.json` version; `DOCKFLOW_COMMIT_COUNT` env overrides the
  count for packaged builds that know it.
- **Stamp on promotion:** `bun run version:stamp`
  (`scripts/app-version.ts --write`) writes the current version into
  `package.json` + `apps/native/tauri.conf.json` as the release snapshot
  for packaged builds. Run it when promoting `dev` -> `main`. The
  stamp lags by its own commit; live derivation stays exact.
  `bun run version:print` prints the current version.
- **Pure logic:** `src/lib/help/version-for-commit-count.ts` +
  `commit-count-from-version.ts`, junk-tolerant, unit-tested including
  the no-reset rule.

## Verification

- Unit: `tests/unit/app-version.test.ts` (no-reset, monotonic,
  fallback, Tauri sync, placement).
- `bun scripts/app-version.ts` prints `0.1.<rev-list count>`.
- After merge + dev/API restart + hard-reload: Settings header and
  Dockflow title bar show `0.1.<count>`; merge another branch,
  restart, count has incremented by the merged commits.
