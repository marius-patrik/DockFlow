# Commit-count versioning <!-- req:commit-count-versioning-0001 -->

Preserved contract detail (former plan: commit-count-versioning.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:commit-count-versioning-0002 -->

Decision (2026-12-31, supersedes the parts-sum scheme): the build <!-- req:commit-count-versioning-0003 -->
number is the number of commits and the version is
`<major>.<minor>.<build>` exactly — build 7915 is `0.1.7915`
everywhere, GitHub tag `v0.1.7915-dev` included. Never resetting.

## Contract <!-- req:commit-count-versioning-0004 -->

- **Version is `<major>.<minor>.<build>` exactly**: patch is the <!-- req:commit-count-versioning-0005 -->
  build number (total git commit count), not a remainder
  (`packages/client/src/lib/help/version-for-commit-count.ts`).
  Major increments on `main` promotion.
- The base version in `package.json` carries the chosen major/minor. <!-- req:commit-count-versioning-0006 -->
  Everything else is automatic.
- **Exact at runtime, never committed:** committing a stamped count <!-- req:commit-count-versioning-0007 -->
  would self-increment and lag by one, so the count is derived by the
  one shared derivation, `packages/server/src/derive-app-version.ts`
  over `packages/server/src/read-commit-count.ts` (the only
  `git rev-list --count HEAD` read; release tooling uses it strictly,
  with no env override):
  - Client: `rsbuild.config.ts` derives at dev/build start and <!-- req:commit-count-versioning-0008 -->
    injects `__DOCKFLOW_APP_VERSION__`;
    `packages/client/src/lib/help/app-version.ts` (`APP_VERSION`, `APP_COMMIT_COUNT`)
    is the single source for Settings header, Dockflow title bar /
    VS Code status bar element, About and diagnostics
    (`.agents/requirements/app-version-display.md`).
  - Server: `packages/server/src/app-version.ts` derives the same count live <!-- req:commit-count-versioning-0009 -->
    for ACP/LSP/MCP client identities.
  - Merges/promotions restart dev + API, which recomputes the count — <!-- req:commit-count-versioning-0010 -->
    the displayed version updates on every merge with no manual step.
- **Fallbacks:** no `.git` (packaged source) uses the stamped <!-- req:commit-count-versioning-0011 -->
  `package.json` version; `DOCKFLOW_COMMIT_COUNT` env overrides the
  count for packaged builds that know it.
- **Every manifest, one scheme:** root + `packages/*`, `plugins/*` <!-- req:commit-count-versioning-0012 -->
  and `apps/*` package.json and Cargo.toml and
  `apps/native/tauri.conf.json` all carry the same stamped version,
  discovered from the tree by `.dev/scripts/version-manifests.ts`
  (a new package/plugin/app is stamped automatically; stamping also
  rewrites the `packages/*` + `plugins/*` workspace versions in
  `bun.lock` so frozen installs stay green, and refuses when the
  lock and the discovered workspaces disagree in count). Release builds stamp
  the same scheme in the CI checkout (`release-version.ts --stamp-version <version>`),
  so the Tauri updater's `latest.json` version and the installed
  bundle version are identical; the release tag `v<version>[-dev]`
  and asset names match it too. Release builds consume the version
  job's canonical version (`--stamp-version`) instead of recounting
  in shallow build checkouts, and signature/installer/tag mismatch
  gates fail the release (issue #1905).
- **Stamp on promotion:** `bun run version:stamp` <!-- req:commit-count-versioning-0013 -->
  (`.dev/scripts/app-version.ts --write`) writes the current version into
  every manifest as the release snapshot for packaged builds. Run it
  when promoting `dev` -> `main`. The stamp lags by its own commit;
  live derivation stays exact. `bun run version:print` prints the
  current version.
- **Pure logic:** `packages/client/src/lib/help/version-for-commit-count.ts` + <!-- req:commit-count-versioning-0014 -->
  `commit-count-from-version.ts`, junk-tolerant, unit-tested including
  the no-reset rule.

## Verification <!-- req:commit-count-versioning-0015 -->

- Unit: `.dev/tests/unit/app-version.test.ts` (no-reset, monotonic, <!-- req:commit-count-versioning-0016 -->
  fallback, Tauri sync, placement),
  `.dev/tests/unit/version-manifests.test.ts` (every committed
  manifest agrees, stamp discovery incl. plugins + bun.lock, planted
  plugin/lock drift named by the gate, release version
  updater-ordered) and `.dev/tests/unit/derive-app-version.test.ts`
  (shared derivation: override, fallback, patch equals the checkout
  count, shallow miscount never derives down).
- `bun .dev/scripts/app-version.ts` prints `<major>.<minor>.<build>` <!-- req:commit-count-versioning-0017 -->
  with the build equal to the rev-list count.
- After merge + dev/API restart + hard-reload: Settings header and <!-- req:commit-count-versioning-0018 -->
  Dockflow title bar show that version; merge another branch,
  restart, count has incremented by the merged commits.
