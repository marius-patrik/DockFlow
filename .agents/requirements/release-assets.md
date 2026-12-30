# Release assets — requirements

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist. Releases publish from `main` promotion via `.github/workflows/release.yml`; unsigned releases are fine, signing secrets are deferred PLAN DECISIONS. This file ships in the server package as `RELEASE.md` (`.dev/scripts/package-server.ts`).

## Version contract

- **Semver parts sum to the total git commit count, never resetting**: commit 6347 can be `3.6340.4`. Major
  increments on `main` promotion; dev merges increment minor or
  patch by PR tag. Contract: `commit-count-versioning.md`.
- Human/tag form: `v<count>`, naming the same count the version's
  parts sum to. Release title: `Dockflow v<count>`.
- `.dev/scripts/release-version.ts` is the single source for release
  count/version/tag/sha and validates a pushed tag against the
  count; `--stamp` stamps that version into every manifest
  (`.dev/scripts/version-manifests.ts`: root + `packages/*`
  package.json, `apps/*` Cargo.toml, Tauri config, bun.lock
  workspace versions) in the CI checkout only, never committed, so
  bundle, updater `latest.json` and host manifest all carry the one
  scheme and compare in commit order.

## Trigger contract

- `workflow_dispatch` (inputs: `prerelease`, default true; `draft`,
  default false) — creates tag `v<count>` at the dispatched commit
  and publishes the release. Dispatch from `main` for real releases.
- Push of a tag matching `v[0-9]+` — the tag must equal the commit
  count at that commit or the workflow fails before building.
- Ordinary pushes/PRs never release. `ci.yml` remains the verify gate.
- Re-running for the same count re-uploads assets with `--clobber`
  and refreshes the notes; it never moves the tag.

## Asset matrix

Client (Tauri, `bun run tauri build`, frontend = Rsbuild `dist/`):

| Platform | Runner | Target | Assets |
| --- | --- | --- | --- |
| macOS arm64 | macos-15-intel (cross-compile; arm64 runners queue-starve) | aarch64-apple-darwin | `.dmg`, `.app.tar.gz` |
| macOS x64 | macos-15-intel | x86_64-apple-darwin | `.dmg`, `.app.tar.gz` |
| Windows x64 | windows-2025 | x86_64-pc-windows-msvc | NSIS `.exe`, `.msi` |
| Windows arm64 | windows-11-arm | aarch64-pc-windows-msvc | NSIS `.exe`, `.msi` |
| Linux x64 | ubuntu-24.04 | x86_64-unknown-linux-gnu | `.deb`, `.rpm`, `.AppImage` |
| Linux arm64 | ubuntu-24.04-arm | aarch64-unknown-linux-gnu | `.deb`, `.rpm`, `.AppImage` |

Server (Bun runtime binary + bundled `server.js`; see below for why
not `bun build --compile`):

| Platform | Runner | Asset |
| --- | --- | --- |
| Linux x64 | ubuntu-24.04 | `.tar.gz` |
| Linux arm64 | ubuntu-24.04-arm | `.tar.gz` |
| macOS arm64 | macos-26 | `.tar.gz` |
| macOS x64 | macos-15-intel | `.tar.gz` |
| Windows x64 | windows-2025 | `.zip` |
| Windows arm64 | windows-11-arm | `.zip` |

Plus `dockflow-web-v<count>.tar.gz` (the static web client on its own)
and `SHA256SUMS` covering every asset. Names:
`dockflow-{client,server,web}-v<count>-<platform>-<arch>[.-<kind>].<ext>`.

### Server archive contents

`.dev/scripts/package-server.ts` stages: the platform Bun binary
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

### Same-origin web serving

The client calls relative `/api/...`, so a standalone server must
serve the web client itself: `packages/server/src/serve-web-client.ts`
serves `dist/` (path-traversal guarded, SPA fallback for non-asset
GETs) when it exists beside the working directory. In dev, Rsbuild
still serves the client and proxies `/api`; `dist/` absent = API-only
behaviour unchanged. The Tauri client bundles the same `dist/`; its
webview origin has no `/api` backend yet — pairing the desktop
client with a server (configurable API base) is a follow-up, stated
in the release notes, not hidden.

## Release job contract

- Build jobs are read-only; only the release job gets
  `contents: write` (+ `id-token`/`attestations` for provenance).
- `.dev/scripts/release-checksums.ts` writes sorted `SHA256SUMS`.
- `.dev/scripts/release-notes.ts` generates notes from the commit
  subjects since the previous `v<count>` tag (capped, with count),
  the asset table with sizes, install/run instructions for server
  and client, checksum verification, and the signing status below.
- Assets get a GitHub build-provenance attestation
  (`actions/attest-build-provenance`, public repo).
- Publishing uses the preinstalled `gh` CLI; no new dependencies
  anywhere in this pipeline (Tauri CLI and Bun are already in the
  tree; Rust comes from the runner's rustup).

## Signing and auto-update

- **Tauri updater (signed, live mechanism)**: `tauri-plugin-updater`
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
- **macOS**: hardened runtime + `minimumSystemVersion` 11.0 in the
  bundle config. Developer ID signing + notarisation activate when
  `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`,
  `APPLE_SIGNING_IDENTITY`, `APPLE_ID`, `APPLE_PASSWORD`,
  `APPLE_TEAM_ID` secrets exist (paid Apple Developer account, same
  blocker as Apple sign-in); until then Gatekeeper warns on first
  launch (right-click -> Open).
- **Windows**: Authenticode activates when `WINDOWS_CERTIFICATE` +
  `WINDOWS_CERTIFICATE_PASSWORD` exist; the workflow imports the
  cert and `.dev/scripts/tauri-release-config.ts` composes thumbprint +
  sha256 + RFC 3161 timestamp URL. Until then SmartScreen warns.
- **Linux**: `.deb`/`.rpm` unsigned; AppImage updates through the
  signed updater. No repo (apt/dnf) publishing.
- **Server binaries**: unsigned on every platform; verify with
  `SHA256SUMS` + provenance attestation.

## Follow-ups (queued in PLAN.md)

1. Signing certs: Apple Developer ID + notarisation, Windows
   Authenticode (PLAN DECISIONS rows 157-158, deferred; unsigned
   releases are fine).
2. Production serving setup (PLAN BACKLOG row 21) and hosted
   instance as future work only (row 113); self-hosting is primary.
