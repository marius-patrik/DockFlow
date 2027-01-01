# Release assets — requirements <!-- req:release-assets-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist. Releases publish from `main` promotion via `.github/workflows/release.yml` (dev prereleases via `dev-release.yml`); macOS client assets are fail-closed on Apple signing (below), other platforms may ship unsigned with that stated in the notes. This file ships in the server package as `RELEASE.md` (`.dev/scripts/package-server.ts`). <!-- req:release-assets-0002 -->

## Version contract <!-- req:release-assets-0003 -->

- **One canonical version: build number = total git commit count, <!-- req:release-assets-0004 -->
  version = `<major>.<minor>.<build>` exactly** (build 7915 is
  `0.1.7915`, never a remainder), never resetting. Major increments
  on `main` promotion; the base version in `package.json` carries
  the chosen major/minor. Contract: `commit-count-versioning.md`.
- GitHub matches the version: tag `v<version>` (`v0.1.7915-dev` on <!-- req:release-assets-0005 -->
  the dev channel), release title `Dockflow v<version>[-dev]`, asset
  names carrying `v<version>[-dev]`. A bare `v<build>` tag is not a
  release tag.
- `.dev/scripts/release-version.ts` is the single source for release <!-- req:release-assets-0006 -->
  count/version/tag/sha and validates a pushed tag against the
  canonical version. The version is computed once in the
  full-history version job; build jobs shallow-checkout and consume
  it via `--stamp-version <version>` (validated, no git count read)
  plus `DOCKFLOW_COMMIT_COUNT=<count>` for in-client `APP_VERSION`
  derivation, stamping every manifest
  (`.dev/scripts/version-manifests.ts`: root + `packages/*`
  package.json, `apps/*` Cargo.toml, Tauri config, bun.lock
  workspace versions) in the CI checkout only, never committed.
  Count-derived stamping refuses a shallow checkout. The updater
  manifest refuses to emit when a signature trusted-comment version
  or the tag disagrees with the manifest version, installer bundle
  filenames are gated against it at collect time, and the host
  manifest gates tag against version — bundle, installer,
  `latest.json`, host manifest, tag/assets and in-client display
  all carry the identical version or the release fails (issue
  #1905).

## Trigger contract <!-- req:release-assets-0007 -->

- `workflow_dispatch` (inputs: `prerelease`, default true; `draft`, <!-- req:release-assets-0008 -->
  default false) — creates tag `v<version>` at the dispatched commit
  and publishes the release. Dispatch from `main` for real releases.
- Push of a tag matching `v*.*.*` / `v*.*.*-dev` — the tag must equal <!-- req:release-assets-0009 -->
  `v<major>.<minor>.<build>[-dev]` for the commit count at that
  commit or the workflow fails before building.
- Ordinary pushes/PRs never release. `ci.yml` remains the verify gate. <!-- req:release-assets-0010 -->
- Re-running for the same count re-uploads assets with `--clobber` <!-- req:release-assets-0011 -->
  and refreshes the notes; it never moves the tag.

## Asset matrix <!-- req:release-assets-0012 -->

Client (Tauri, `bun run tauri build`, frontend = Rsbuild `dist/`): <!-- req:release-assets-0013 -->

<!-- req:release-assets-0014 -->

| Platform | Runner | Target | Assets |
| --- | --- | --- | --- |
| macOS arm64 | macos-15-intel (cross-compile; arm64 runners queue-starve) | aarch64-apple-darwin | `.dmg`, `.app.tar.gz` |
| macOS x64 | macos-15-intel | x86_64-apple-darwin | `.dmg`, `.app.tar.gz` |
| Windows x64 | windows-2025 | x86_64-pc-windows-msvc | NSIS `.exe`, `.msi` |
| Windows arm64 | windows-11-arm | aarch64-pc-windows-msvc | NSIS `.exe`, `.msi` |
| Linux x64 | ubuntu-24.04 | x86_64-unknown-linux-gnu | `.deb`, `.rpm`, `.AppImage` |
| Linux arm64 | ubuntu-24.04-arm | aarch64-unknown-linux-gnu | `.deb`, `.rpm`, `.AppImage` |

Server (Bun runtime binary + bundled `server.js`; see below for why <!-- req:release-assets-0015 -->
not `bun build --compile`):

<!-- req:release-assets-0016 -->

| Platform | Runner | Asset |
| --- | --- | --- |
| Linux x64 | ubuntu-24.04 | `.tar.gz` |
| Linux arm64 | ubuntu-24.04-arm | `.tar.gz` |
| macOS arm64 | macos-26 | `.tar.gz` |
| macOS x64 | macos-15-intel | `.tar.gz` |
| Windows x64 | windows-2025 | `.zip` |
| Windows arm64 | windows-11-arm | `.zip` |

Plus `dockflow-web-v<version>[-dev].tar.gz` (the static web client on <!-- req:release-assets-0017 -->
its own) and `SHA256SUMS` covering every asset. Names:
`dockflow-{client,server,web}-v<version>[-dev]-<platform>-<arch>[.-<kind>].<ext>`.

### Server archive contents <!-- req:release-assets-0018 -->

`.dev/scripts/package-server.ts` stages: the platform Bun binary <!-- req:release-assets-0019 -->
(`bun`/`bun.exe`), the bundled `server.js`, `dockflow-server` and
`dockflow-migrate` launchers (`.cmd` on Windows) that run from the
archive directory, `dist/` (web client — the server serves it
same-origin, see below), the runtime files the server spawns
(`cad/kernel.py`, `acp/mock-agent.ts` — `RUNTIME_FILES` in
`.dev/scripts/package-server.ts`, sources under
`packages/server/src/`), the checked-in DB migrations
(`db/migrations/`) with the packaged migrator (`db/migrate.ts`,
source `packages/server/src/db/migrate.ts`: advisory-locked,
per-migration transactions, drizzle-compatible hash bookkeeping,
`pg` shipped as a sidecar), `LICENSE`, `settings.yaml` (the
canonical settings schema), `.data/resourcepacks/` (built-in
profile/theme data; `.data/user-profiles/` is runtime state and
never ships), `.env.example`, `README.md`, this plan as
`RELEASE.md`, and the native/binary sidecars Bun cannot embed in
a compiled executable, copied from the platform's installed
`node_modules`: `@parcel/watcher` (+ platform package), `sharp`
(+ `@img/*`), `dugite` (bundled git), `@vscode/ripgrep` (rg),
`embedded-postgres` (+ platform package), `clipper2-wasm`,
`harfbuzzjs`, plus their full dependency closure (required deps
always, optional per-platform packages when installed).
A single compiled executable was tried first and rejected on
evidence: `bun build --compile` cannot resolve `--external`
packages at runtime (`Cannot find package 'sharp' from
'/$bunfs/root/...'`, verified 2026-12-27), and the native packages
cannot be embedded. Those packages are `--external` at bundle time
and resolve from `node_modules/` beside `server.js`. Packaging is
fail-closed: a missing manifest file, required sidecar or staged
path (`REQUIRED_ARCHIVE_PATHS`) aborts before any archive is
written, naming every missing piece. `embedded-postgres` ships no
Windows-arm64 binaries, so that archive needs an external
Postgres. External tools the server shells out to (pandoc, typst,
ffmpeg, yt-dlp, ngspice, gh) are not bundled; features using them
degrade until installed. Provisioning a packaged host: set
`DATABASE_URL` (and `MIGRATION_DATABASE_URL` when migrations run
as a separate role), run `./dockflow-migrate`, then
`./dockflow-server`.

### Same-origin web serving <!-- req:release-assets-0020 -->

The client calls relative `/api/...`, so a standalone server must <!-- req:release-assets-0021 -->
serve the web client itself: `packages/server/src/serve-web-client.ts`
serves `dist/` (path-traversal guarded, SPA fallback for non-asset
GETs) when it exists beside the working directory. In dev, Rsbuild
still serves the client and proxies `/api`; `dist/` absent = API-only
behaviour unchanged. The Tauri client bundles the same `dist/`; its
webview origin has no `/api` backend yet — pairing the desktop
client with a server (configurable API base) is a follow-up, stated
in the release notes, not hidden.

## Release job contract <!-- req:release-assets-0022 -->

- Build jobs are read-only; only the release job gets <!-- req:release-assets-0023 -->
  `contents: write` (+ `id-token`/`attestations` for provenance).
- `.dev/scripts/release-checksums.ts` writes sorted `SHA256SUMS`. <!-- req:release-assets-0024 -->
- `.dev/scripts/release-notes.ts` generates notes from the commit <!-- req:release-assets-0025 -->
  subjects since the previous `v<version>` tag (capped, with count),
  the asset table with sizes, install/run instructions for server
  and client, checksum verification, and the signing status below.
- Assets get a GitHub build-provenance attestation <!-- req:release-assets-0026 -->
  (`actions/attest-build-provenance`, public repo).
- Publishing uses the preinstalled `gh` CLI; no new dependencies <!-- req:release-assets-0027 -->
  anywhere in this pipeline (Tauri CLI and Bun are already in the
  tree; Rust comes from the runner's rustup).

## Signing and auto-update <!-- req:release-assets-0028 -->

- **Tauri updater (signed, live mechanism)**: `tauri-plugin-updater` <!-- req:release-assets-0029 -->
  in the native shell, pubkey + endpoint in
  `apps/native/tauri.conf.json` (`plugins.updater`). The private key
  lives only in the `TAURI_SIGNING_PRIVATE_KEY` repo secret.
  Release builds pass `bundle.createUpdaterArtifacts` via
  `.dev/scripts/tauri-release-config.ts` when the secret exists, collect
  the `.sig` updater bundles, and `.dev/scripts/updater-manifest.ts`
  writes `latest.json` (platform entries -> versioned release asset
  URLs). The manifest publishes on the release and mirrors to the
  rolling `updater` prerelease, which is the endpoint installed
  clients read (`releases/download/updater/latest.json`), so
  prerelease builds still update. The app checks once per launch
  and offers Install, then Restart; signatures verify natively
  against the pubkey before install.
- **macOS**: hardened runtime + `minimumSystemVersion` 11.0 in the <!-- req:release-assets-0030 -->
  bundle config, no entitlements file (none needed yet). Signing is
  fail-closed (issue #1944): an unsigned bundle is only linker
  ad-hoc signed with unsealed resources, so Gatekeeper refuses a
  quarantined download as "damaged" — it never ships. The gate
  (`.dev/scripts/apple-signing.ts`, the one definition of the
  secret names and the client matrix) publishes macOS client assets
  only when all of `APPLE_CERTIFICATE` (base64 Developer ID
  Application `.p12`), `APPLE_CERTIFICATE_PASSWORD`,
  `APPLE_SIGNING_IDENTITY`, `APPLE_ID`, `APPLE_PASSWORD`
  (app-specific), `APPLE_TEAM_ID` exist (paid Apple Developer
  account, same blocker as Apple sign-in). None set = macOS client
  jobs withheld, other platforms release, notes name the missing
  secrets; a partial set fails the release early naming them. When
  configured, Tauri signs + notarises + staples the `.app`,
  `.dev/scripts/verify-macos-bundle.ts` signs + notarises + staples
  the `.dmg` and verifies both (`codesign --verify --deep
  --strict`, Developer ID authority + team + hardened runtime +
  sealed resources, `spctl --assess`, `stapler validate`) before
  upload; any failure blocks the macOS assets.
- **Windows**: Authenticode activates when `WINDOWS_CERTIFICATE` + <!-- req:release-assets-0031 -->
  `WINDOWS_CERTIFICATE_PASSWORD` exist; the workflow imports the
  cert and `.dev/scripts/tauri-release-config.ts` composes thumbprint +
  sha256 + RFC 3161 timestamp URL. Until then SmartScreen warns.
- **Linux**: `.deb`/`.rpm` unsigned; AppImage updates through the <!-- req:release-assets-0032 -->
  signed updater. No repo (apt/dnf) publishing.
- **Server binaries**: unsigned on every platform; verify with <!-- req:release-assets-0033 -->
  `SHA256SUMS` + provenance attestation.

## Follow-ups (queued as GitHub issues) <!-- req:release-assets-0034 -->

1. Signing certs: maintainer adds the six `APPLE_*` secrets above <!-- req:release-assets-0035 -->
   (issue #1944; macOS client withheld until then), Windows
   Authenticode deferred.
2. Production serving setup and hosted <!-- req:release-assets-0036 -->
   instance as future work only; self-hosting is primary.
