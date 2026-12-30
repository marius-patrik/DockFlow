---
title: Native shell and updates requirements
status: implemented for the Tauri shell, releases and signed host update manifests; in-app host update apply planned
updated: 2026-12-29
---

# Native shell and updates

Status: implemented for the Tauri native shell, the release
pipeline and signed host update manifests (PRD §1, §6, §10). The
in-app host-update apply/version-switching mechanism is planned
(auto-update defaults decided 2026-12-30: stable default, auto-update on, dev opt-in, `none` wins); the serving host
auto-updates to `dev` through its interim supervisor scaffold
meanwhile.

## Purpose

Dockflow runs in a browser tab or in a native desktop shell with the
same client, and every install can identify its version exactly.
Releases are reproducible, checksummed, and honest about signing.

## Behaviour and interfaces

- The native shell is Tauri (`apps/native/`), never Electron; builds
  run on the Mac and in release CI, as the VM carries no Rust
  toolchain. `detectShellKind()` is the only Tauri probe, and
  shell-aware defaults (for example browser-reserved keybindings)
  remap through the keybinding catalogue, with user overrides winning
  in both shells.
- Version identity is commit-count based: semver parts sum to the
  total commit count and only grow (commit 6347 can be 3.6340.4);
  the human/tag form is `v<count>`. Major increments on `main`
  promotion; `dev` merges choose minor or patch by PR tag.
  `APP_VERSION` (`packages/client/src/lib/help/app-version.ts`) is the single source
  for About, diagnostics, Preferences, and the placeable `app-version`
  shell element (`general.appVersionFormat`).
- Releases publish from `main` promotion by dispatch or a `v<count>`
  tag validated against the commit count: Tauri client and Bun server
  for macOS/Windows/Linux on x64 and arm64, with checksums, release
  notes, and provenance. Ordinary pushes and pull requests never
  release. Unsigned releases are the current route; signing is an
  optional later step once signing secrets exist.
- Host update manifests are signed with the same minisign key as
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
- The planned update feature gives any install (Tauri client,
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

## Data and persistence

User data, the data directory, and `.env` live outside the versioned
install directory and are never touched by an update; migrations in
an update are expand-only. A dirty dev checkout blocks version
switching with a clear error and is never stashed silently.

## Configuration

`update.channel` is the shipped control: it defaults to `stable`
(automatic launch check on), `insider` (dev) applies only when
explicitly selected, and `none` turns checks off and wins over the
default. Pin, interval, and restart-to-apply are the planned
Preferences → About/Updates controls. Signing
configuration is host/CI secrets: empty signing env stays unset, or
Tauri codesigns with an empty identity. Deep links are under review
with approval deferred, alongside the host-update mechanism.

## Invariants and security

- No unsigned apply path in the planned updater: manifest signature
  and asset checksums verify before anything is applied, and a
  failed health check rolls back automatically.
- Version numbers only grow; a release tag that does not equal the
  commit count fails before building, and re-running a release
  refreshes assets without moving the tag.
- The native shell adds no capability the web client lacks beyond
  shell-aware defaults; permissions and host access are identical
  (see [auth.md](auth.md), [security.md](security.md)).

## Verification

The release workflow validates the tag/count contract before
building and publishes checksums and provenance with the assets;
`bun run verify` covers version formatting and what's-new logic in
unit tests. Live verification is the serving host on current `dev`
with health green and the client signed in.

## Links

- Product: [PRD §1, §6, §10](../../PRD.md); rules:
  [AGENTS.md](../../AGENTS.md); work list: [PLAN.md](../../PLAN.md)
- Decisions: [ADR-0001 Tauri](../decisions/0001-tauri-not-electron.md),
  [ADR-0017 server processing](../decisions/0017-server-processing-client-frontend.md)
- Plans: [update-and-version-switching](../plans/update-and-version-switching.md),
  [release-assets](../requirements/release-assets.md),
  [commit-count-versioning](../plans/commit-count-versioning.md),
  [app-version-display](../plans/app-version-display.md)
- Sibling contracts: [data-server-api.md](data-server-api.md),
  [i18n-help.md](i18n-help.md), [quality-ci.md](quality-ci.md)
