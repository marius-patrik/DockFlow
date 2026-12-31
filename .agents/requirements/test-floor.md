# Test floor — requirements <!-- req:test-floor-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist. Positive contract: what the test system guarantees, and how new tests join it. <!-- req:test-floor-0002 -->

## Layers <!-- req:test-floor-0003 -->

1. **Unit tests** (`.dev/tests/unit/*.test.ts`, `bun test`, `bun run test`): <!-- req:test-floor-0004 -->
   pure libraries with no DOM/network/DB — theme-stack resolution,
   context-menu config, colour parsing, shell-spacing CSS tokens,
   diagram Mermaid parse/generate, keychain crypto. Fast (<5 s), always
   run in `bun run verify` (including `--quick`).
2. **Smoke tests** (membership derived by <!-- req:test-floor-0005 -->
   `.dev/scripts/smoke-registry.ts`): subsystem round-trips that may
   touch the filesystem/binaries (pandoc, typst, zip). Every
   `.dev/scripts/*-smoke.ts` file joins the suite automatically;
   per-smoke lane/needs/timeout overrides live only in the registry
   (`client-smoke` headless, `backup-drill` manual). A full local
   verify runs the smoke lane on the host; in CI the same derived
   lane runs exactly once inside the app image (`smoke-container`
   job), required by the `Verify` aggregator.
3. **Headless flow tests** (`.dev/scripts/e2e-flow.ts`, `bun run test:e2e`): <!-- req:test-floor-0006 -->
   real browser (playwright-core + chrome-headless-shell from
   `~/workspace/tools/pwtest`, no repo dependency) against the dev
   server: sign in with the fixed test account, open panels, change a
   setting and see it persist, terminal echo round-trip. Verify runs it
   in the headless section when Chrome + dev server are available and
   records an explicit skip with reason otherwise; `--quick` /
   `--no-headless` skip it. Chrome resolves via `DOCKFLOW_CHROME_BIN`,
   else the pwtest layout under `DOCKFLOW_PWTEST`
   (`.dev/scripts/chrome-bin.ts`).

## Contracts <!-- req:test-floor-0007 -->

- Unit tests import from `packages/client/src/` by relative path and assert behaviour, <!-- req:test-floor-0008 -->
  never implementation details that a refactor may rename.
- The e2e account is `e2e-test@example.com` (created on first run, <!-- req:test-floor-0009 -->
  reused after; never a real user's credentials). The flow is
  idempotent and leaves settings as it found them where practical.
- Terminal echo is proven by the shell writing a marker file the test <!-- req:test-floor-0010 -->
  reads back — WebGL canvas text is not DOM-readable.
- A failing test fails `bun run verify` (exit 1) with the test name in <!-- req:test-floor-0011 -->
  the summary. Skips always carry a reason.
- New pure lib => new `.dev/tests/unit/<lib>.test.ts` in the same change. <!-- req:test-floor-0012 -->
  New user-visible flow => extend `.dev/scripts/e2e-flow.ts`.
- CI (`.github/workflows/ci.yml`) provisions Postgres, the API + dev <!-- req:test-floor-0013 -->
  server, and Chrome, seeds the e2e account with host access
  (`.dev/scripts/ci-seed-e2e.ts`), then runs
  `bun run verify -- --require-headless`: missing Chrome/server fails
  instead of skipping, so a green run always includes unit + e2e.
  The Verify job is a required status check on `main` (merge to main
  only with green CI, tests included).
