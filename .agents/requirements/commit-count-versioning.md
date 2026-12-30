# Commit-count versioning

Decision: semver parts always add up to the number of commits,
never resetting.

## Contract

- **Semver parts sum to the total git commit count, never resetting**: commit 6347 can be `3.6340.4`
  (3 + 6340 + 4 = 6347). Major increments on `main` promotion; dev
  merges increment minor or patch by PR tag; patch is the remainder
  so the parts always add up to the exact count
  (`packages/client/src/lib/help/version-for-commit-count.ts`).
- The base version in `package.json` carries the chosen major/minor.
  Everything else is automatic.
- **Exact at runtime, never committed:** committing a stamped count
  would self-increment and lag by one, so the count is derived by the
  one shared derivation, `packages/server/src/derive-app-version.ts`
  over `packages/server/src/read-commit-count.ts` (the only
  `git rev-list --count HEAD` read; release tooling uses it strictly,
  with no env override):
  - Client: `rsbuild.config.ts` derives at dev/build start and
    injects `__DOCKFLOW_APP_VERSION__`;
    `packages/client/src/lib/help/app-version.ts` (`APP_VERSION`, `APP_COMMIT_COUNT`)
    is the single source for Settings header, Dockflow title bar /
    VS Code status bar element, About and diagnostics
    (`.agents/requirements/app-version-display.md`).
  - Server: `packages/server/src/app-version.ts` derives the same count live
    for ACP/LSP/MCP client identities.
  - Merges/promotions restart dev + API, which recomputes the count —
    the displayed version updates on every merge with no manual step.
- **Fallbacks:** no `.git` (packaged source) uses the stamped
  `package.json` version; `DOCKFLOW_COMMIT_COUNT` env overrides the
  count for packaged builds that know it.
- **Every manifest, one scheme:** root + `packages/*`, `plugins/*`
  and `apps/*` package.json and Cargo.toml and
  `apps/native/tauri.conf.json` all carry the same stamped version,
  discovered from the tree by `.dev/scripts/version-manifests.ts`
  (a new package/plugin/app is stamped automatically; stamping also
  rewrites the `packages/*` + `plugins/*` workspace versions in
  `bun.lock` so frozen installs stay green, and refuses when the
  lock and the discovered workspaces disagree in count). Release builds stamp
  the same scheme in the CI checkout (`release-version.ts --stamp`),
  so the Tauri updater's `latest.json` version and the installed
  bundle version compare in commit order; the release tag `v<count>`
  names the same count the version's parts sum to.
- **Stamp on promotion:** `bun run version:stamp`
  (`.dev/scripts/app-version.ts --write`) writes the current version into
  every manifest as the release snapshot for packaged builds. Run it
  when promoting `dev` -> `main`. The stamp lags by its own commit;
  live derivation stays exact. `bun run version:print` prints the
  current version.
- **Pure logic:** `packages/client/src/lib/help/version-for-commit-count.ts` +
  `commit-count-from-version.ts`, junk-tolerant, unit-tested including
  the no-reset rule.

## Verification

- Unit: `.dev/tests/unit/app-version.test.ts` (no-reset, monotonic,
  fallback, Tauri sync, placement),
  `.dev/tests/unit/version-manifests.test.ts` (every committed
  manifest agrees, stamp discovery incl. plugins + bun.lock, planted
  plugin/lock drift named by the gate, release version
  updater-ordered) and `.dev/tests/unit/derive-app-version.test.ts`
  (shared derivation: override, fallback, parts sum to the checkout
  count).
- `bun .dev/scripts/app-version.ts` prints the semver whose parts sum
  to the rev-list count.
- After merge + dev/API restart + hard-reload: Settings header and
  Dockflow title bar show that version; merge another branch,
  restart, count has incremented by the merged commits.
