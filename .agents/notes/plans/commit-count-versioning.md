# Commit-count versioning

Patrik 2026-12-27 23:24, after asking how semver resets work: "I dont
want it to I want to always add up to the number of commits".

## Contract

- **Semver parts sum to the total git commit count, never resetting**
  (Patrik 2026-12-29): commit 6347 can be `3.6340.4`
  (3 + 6340 + 4 = 6347). Major increments on `main` promotion; dev
  merges increment minor or patch by PR tag; patch is the remainder
  so the parts always add up to the exact count
  (`src/lib/help/version-for-commit-count.ts`).
- The base version in `package.json` carries the chosen major/minor.
  Everything else is automatic.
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
  (`.dev/scripts/app-version.ts --write`) writes the current version into
  `package.json` + `apps/native/tauri.conf.json` as the release snapshot
  for packaged builds. Run it when promoting `dev` -> `main`. The
  stamp lags by its own commit; live derivation stays exact.
  `bun run version:print` prints the current version.
- **Pure logic:** `src/lib/help/version-for-commit-count.ts` +
  `commit-count-from-version.ts`, junk-tolerant, unit-tested including
  the no-reset rule.

## Verification

- Unit: `.dev/tests/unit/app-version.test.ts` (no-reset, monotonic,
  fallback, Tauri sync, placement).
- `bun .dev/scripts/app-version.ts` prints `0.1.<rev-list count>`.
- After merge + dev/API restart + hard-reload: Settings header and
  Dockflow title bar show `0.1.<count>`; merge another branch,
  restart, count has incremented by the merged commits.
