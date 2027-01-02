---
title: Native shell and updates requirements
status: implemented for the Tauri shell, releases and signed host update manifests; in-app host update apply planned
updated: 2026-12-29
# req:native-updates-0001
---

# Native shell and updates <!-- req:native-updates-0002 -->

Status: implemented for the Tauri native shell, the release <!-- req:native-updates-0003 -->
pipeline and signed host update manifests (PRD §1, §6, §10). The
in-app host-update apply/version-switching mechanism is planned
(auto-update defaults decided 2026-12-30: stable default, auto-update on, dev opt-in, `none` wins); the serving host
auto-updates to `dev` through its interim supervisor scaffold
meanwhile.

## Purpose <!-- req:native-updates-0004 -->

Dockflow runs in a browser tab or in a native desktop shell with the <!-- req:native-updates-0005 -->
same client, and every install can identify its version exactly.
Releases are reproducible, checksummed, and honest about signing.

## Behaviour and interfaces <!-- req:native-updates-0006 -->

- The native shell is Tauri (`apps/native/`), never Electron; builds <!-- req:native-updates-0007 -->
  run on the Mac and in release CI, as the VM carries no Rust
  toolchain. `detectShellKind()` is the only Tauri probe, and
  shell-aware defaults (for example browser-reserved keybindings)
  remap through the keybinding catalogue, with user overrides winning
  in both shells.
- Version identity is commit-count based: semver parts sum to the <!-- req:native-updates-0008 -->
  total commit count and only grow (commit 6347 can be 3.6340.4);
  the human/tag form is `v<count>`. Major increments on `main`
  promotion; `dev` merges choose minor or patch by PR tag.
  `APP_VERSION` (`packages/client/src/lib/help/app-version.ts`) is the single source
  for About, diagnostics, Preferences, and the placeable `app-version`
  shell element (`general.appVersionFormat`).
- Releases publish from `main` promotion by dispatch or a `v<count>` <!-- req:native-updates-0009 -->
  tag validated against the commit count: Tauri client and Bun server
  for macOS/Windows/Linux on x64 and arm64, with checksums, release
  notes, and provenance. Ordinary pushes and pull requests never
  release. Unsigned releases are the current route; signing is an
  optional later step once signing secrets exist.
- Host update manifests are signed with the same minisign key as <!-- req:native-updates-0010 -->
  the client updater bundles (one CI-secret custody): each release
  publishes `host-manifest.json` (server + web assets, SHA-256 and
  size per asset, channel/version/tag/SHA) plus its `.sig`, mirrored
  to the rolling `updater` release, and the release workflow
  verifies the signature against the shipped pubkey before
  publishing. Hosts verify with
  `.dev/scripts/verify-host-update-manifest.ts` before trusting any
  URL or checksum; with no signing secret no host manifest is
  published. Self-hosters with their own key override the pubkey
  (`--pubkey`/`DOCKFLOW_UPDATE_PUBKEY`).
- The planned update feature gives any install (Tauri client, <!-- req:native-updates-0011 -->
  self-hosted server, dev checkout) in-app update and version
  switching across stable, dev, pinned, and specific-commit channels
  with rollback: a signed manifest per channel, signature verified
  before download, checksums before apply, atomic swap beside the
  current version, `/api/health` check, and auto-rollback on failure.
  The same operations project to tRPC and MCP. Auto-update defaults are
  decided (plan D2, 2026-12-30): stable is the default channel with
  automatic checks on, dev/insider is opt-in only, and
  `update.channel: none` wins whenever set; the interim `.dev/ops/host/` scaffold
  (supervisor plus 5-minute fast-forward-only `dev` update) serves
  the live host until then and is deleted when the feature lands.

## Data and persistence <!-- req:native-updates-0012 -->

User data, the data directory, and `.env` live outside the versioned <!-- req:native-updates-0013 -->
install directory and are never touched by an update; migrations in
an update are expand-only. A dirty dev checkout blocks version
switching with a clear error and is never stashed silently.

## Configuration <!-- req:native-updates-0014 -->

`update.channel` is the shipped control: it defaults to `stable` <!-- req:native-updates-0015 -->
(automatic launch check on), `insider` (dev) applies only when
explicitly selected, and `none` turns checks off and wins over the
default. The native check sends only the channel name to the Rust
`check_native_update` command, which owns the endpoint mapping —
`stable` reads the rolling `updater` manifest release, `insider`
reads `updater-dev`, and within either release the install's own
class manifest (`latest.json` brainless, `latest-integrated.json`
integrated, per the bundled-server class test) — because the
updater plugin's JS API cannot set endpoints; the webview never
supplies a manifest URL. Pin, interval, and restart-to-apply are
the planned Preferences → About/Updates controls. Signing
configuration is host/CI secrets: empty signing env stays unset, or
Tauri codesigns with an empty identity. Deep links are under review
with approval deferred, alongside the host-update mechanism.

## Invariants and security <!-- req:native-updates-0016 -->

- No unsigned apply path in the planned updater: manifest signature <!-- req:native-updates-0017 -->
  and asset checksums verify before anything is applied, and a
  failed health check rolls back automatically.
- Version numbers only grow; a release tag that does not equal the <!-- req:native-updates-0018 -->
  commit count fails before building, and re-running a release
  refreshes assets without moving the tag.
- The native shell adds no capability the web client lacks beyond <!-- req:native-updates-0019 -->
  shell-aware defaults; permissions and host access are identical
  (see [auth.md](auth.md), [security.md](security.md)).

## Verification <!-- req:native-updates-0020 -->

The release workflow validates the tag/count contract before <!-- req:native-updates-0021 -->
building and publishes checksums and provenance with the assets;
`bun run verify` covers version formatting and what's-new logic in
unit tests. Live verification is the serving host on current `dev`
with health green and the client signed in.

## Links <!-- req:native-updates-0022 -->

- Product: [PRD §1, §6, §10](../PRD.md); rules: <!-- req:native-updates-0023 -->
  [AGENTS.md](../AGENTS.md); work list: GitHub issues
- Decisions: [ADR-0001 Tauri](../decisions/0001-tauri-not-electron.md), <!-- req:native-updates-0024 -->
  [ADR-0017 server processing](../decisions/0017-server-processing-client-frontend.md)
- Contracts: [update-and-version-switching](update-and-version-switching.md), <!-- req:native-updates-0025 -->
  [release-assets](../requirements/release-assets.md),
  [commit-count-versioning](commit-count-versioning.md),
  [app-version-display](app-version-display.md)
- Sibling contracts: [data-server-api.md](data-server-api.md), <!-- req:native-updates-0026 -->
  [i18n-help.md](i18n-help.md), [quality-ci.md](quality-ci.md)

## Plan-converted requirements (2026-12-30) <!-- req:native-updates-0027 -->

Converted from former plan `app-version-display.md`, <!-- req:native-updates-0028 -->
`.agents/requirements/commit-count-versioning.md` and
`.agents/requirements/update-and-version-switching.md` (issue #1588).
Version identity and signed host manifests above; below is the
residue.

### App version display <!-- req:native-updates-0029 -->

- [x] Single source `APP_VERSION` in <!-- req:native-updates-0030 -->
  `packages/client/src/lib/help/app-version.ts`; About, diagnostics,
  Settings and the shell element read that constant; server client
  identities (ACP, LSP, MCP) derive the same count live
  (`packages/server/src/app-version.ts`).
- [x] Shell element `app-version` in the shell element registry <!-- req:native-updates-0031 -->
  (`packages/client/src/lib/shell-layout.ts`), placeable in titlebar /
  statusbar / sidebar, movable and removable in shell layout edit
  mode like every element. No profile special-case code: placement
  is layer/default data only. Default placement: Dockflow title bar
  (profile layout data + `defaultShellLayout()`), VS Code status bar
  (profile layout data, right side before panel status),
  Claude/ChatGPT/macOS/Windows not placed (users can add it in edit
  mode).
- [x] Format setting `general.appVersionFormat` (`name-version` <!-- req:native-updates-0032 -->
  default | `version` | `plain` | `hidden`), theme-managed so
  profile layers can set it, owned by the element's Configure keys;
  pure resolver `packages/client/src/lib/help/format-app-version.ts`
  (junk resolves to default); `hidden` renders nothing while the
  element stays placed.
- [x] Settings panel header shows `Dockflow version <APP_VERSION>` <!-- req:native-updates-0033 -->
  next to the profile-scope note (EN/CS/SK `settingsAppVersion`),
  always visible regardless of section. Clicking the shell element
  opens Settings. New strings land EN/CS/SK together.

### Commit-count versioning <!-- req:native-updates-0034 -->

- [x] Version is `<major>.<minor>.<build>` exactly, build number = <!-- req:native-updates-0035 -->
  total git commit count, never resetting (build 7915 is `0.1.7915`
  everywhere, GitHub tag `v0.1.7915-dev` included)
  (`packages/client/src/lib/help/version-for-commit-count.ts`).
  The base version in `package.json` carries the chosen major/minor.
- [x] Exact at runtime, never committed: `rsbuild.config.ts` <!-- req:native-updates-0036 -->
  computes `git rev-list --count HEAD` at dev/build start and
  injects `__DOCKFLOW_APP_VERSION__`; `APP_VERSION` /
  `APP_COMMIT_COUNT` are the single client source; the server
  derives the same count live. Merges/promotions restart dev + API
  and recompute — the displayed version updates on every merge with
  no manual step.
- [x] Fallbacks: no `.git` (packaged source) uses the stamped <!-- req:native-updates-0037 -->
  `package.json` version; `DOCKFLOW_COMMIT_COUNT` env overrides the
  count for packaged builds that know it.
- [x] Every manifest, one scheme: root + package.json, <!-- req:native-updates-0038 -->
  `apps/*` Cargo.toml and `apps/native/tauri.conf.json` carry the
  same stamped version, discovered from the tree by
  `.dev/scripts/version-manifests.ts` (a new package/app is stamped
  automatically; stamping also rewrites workspace versions in
  `bun.lock`); release builds stamp the same scheme in the CI
  checkout (`release-version.ts --stamp`) so the Tauri updater's
  `latest.json` version and the installed bundle version compare in
  commit order; the release tag `v<count>` names the same count.
- [x] Stamp on promotion: `bun run version:stamp` writes the current <!-- req:native-updates-0039 -->
  version into every manifest as the release snapshot; run when
  promoting `dev` to `main`; the stamp lags by its own commit, live
  derivation stays exact. `bun run version:print` prints the current
  version. Pure logic (`version-for-commit-count.ts` +
  `commit-count-from-version.ts`) is junk-tolerant and unit-tested
  including the no-reset rule
  (`.dev/tests/unit/app-version.test.ts`,
  `.dev/tests/unit/version-manifests.test.ts`).

### Host update and version switching <!-- req:native-updates-0040 -->

Already shipped outside this plan: the Tauri client updater (signed <!-- req:native-updates-0041 -->
`latest.json` mirrored to the rolling `updater` release, pubkey in
`apps/native/tauri.conf.json`, private key a repo secret only, launch
check honouring `update.channel` including `none`). OS code-signing
stays unsigned by decision; updater-manifest signing is the separate
mechanism. The interim host scaffold `.dev/ops/host/` (Windows
Scheduled Task / macOS LaunchAgent / systemd user unit running
`supervise` + 5-minute ff-only `dev` update with
restart-only-what-changed classification) serves the live client
until the product feature lands, and is deleted when it does.

- [x] D1 signing: the host manifest (`host-manifest.json`, server + <!-- req:native-updates-0042 -->
  web assets with SHA-256/size) reuses the shipped client updater
  key; the release workflow builds it
  (`.dev/scripts/host-update-manifest.ts`), signs it with the Tauri
  signer under the `TAURI_SIGNING_PRIVATE_KEY` CI secret, verifies it
  against the shipped `plugins.updater.pubkey` before publishing,
  and mirrors it with its `.sig` to the rolling `updater` release.
  Hosts verify with `.dev/scripts/verify-host-update-manifest.ts`
  (minisign `ED`/`Ed`, trusted comment, schema, expected
  channel/version; `--pubkey`/`DOCKFLOW_UPDATE_PUBKEY` for
  self-hosters). No signing secret means no host manifest is
  published — never an unsigned one.
- [x] D2 defaults, decided and implemented in the shipped <!-- req:native-updates-0043 -->
  client defaults (`settings.yaml`, `SETTING_DEFAULTS`,
  `resolveUpdateChannel`: unset/junk resolves to `stable`, explicit
  `none`/`insider` honoured): stable is the default channel with
  auto-update on, dev/insider is opt-in only, `update.channel: none`
  wins whenever set. Host apply inherits the same defaults.
- [ ] Version identity as one `VersionInfo` type shared <!-- req:native-updates-0044 -->
  client/server/MCP: commit-count semver plus git SHA and channel
  (`stable|dev|pinned`); signed update manifest per channel
  (version, SHA, assets per platform for client+server, checksums,
  min-supported, notes); stable manifests from GitHub Releases, dev
  manifest generated by CI on every `dev` push; signature verified
  before download, checksums before apply, no unsigned apply path.
- [ ] `updates.status/check` (read-only) + Preferences display, then <!-- req:native-updates-0045 -->
  server apply/rollback: download to a staging dir beside the
  current install, verify, run migrations expand-only, swap
  symlink/dir atomically, health-check `/api/health`, auto-rollback
  to the previous version on failure. Data dir and `.env` live
  outside the versioned dir and are never touched. The staging
  layout is path-agnostic across the multipackage server move.
  Auto-update interval setting.
- [ ] Version switching UI: Preferences, About/Updates with channel <!-- req:native-updates-0046 -->
  picker, version list (releases + recent dev builds), pin/rollback,
  auto-update toggle + interval (everything configurable),
  update-now, restart-to-apply. The same operations are tRPC
  procedures auto-projected to MCP
  (`updates.status/check/apply/rollback/setChannel`) with the same
  confirmation gates; apply/rollback are gated actions, never
  silent.
- [ ] Dev-checkout switching: fetch + checkout target ref + install <!-- req:native-updates-0047 -->
  + db:push + restart, driven by the same procedures, with the <!-- req:native-updates-0048 -->
  scaffold's restart-only-what-changed classification (client-only <!-- req:native-updates-0049 -->
  HMR, API restart batched, db:push only for schema paths, install
  only for package/lock changes). A dirty tree blocks switching with
  a clear error; nothing is stashed silently. A stale git lock fails
  loudly instead of looping.
- [ ] In-app autostart registration (Windows Scheduled Task / macOS <!-- req:native-updates-0050 -->
  LaunchAgent / systemd user unit) from Preferences, replacing
  `.dev/ops/host` registration; uninstall removes it. Registration
  is explicit opt-in, never a side effect of install. The desktop
  live client migrates to the in-app mechanism in this step,
  verified signed-in panel by panel before the scaffold is deleted.
- [ ] Tauri client channel parity: dev/pinned channels and version <!-- req:native-updates-0051 -->
  list in the shipped updater flow (stable + `none` already work).
