# Release assets — requirements <!-- req:release-assets-0001 -->

Status: implemented. Canonical matrix: `.dev/scripts/release-asset-matrix.ts` (issue #1900); workflow job matrices, asset naming and this file derive from it. Hand-maintaining any in parallel is a second definition and the design is wrong. macOS client assets are fail-closed on Apple signing (issue #1944): unsigned macOS bundles are withheld, never shipped as damaged. This file ships in the headless archive as `RELEASE.md`. <!-- req:release-assets-0002 -->

## Version contract <!-- req:release-assets-0003 -->

- Canonical version is `0.1.<build>`, build = total git commit count. The same string appears in the GitHub tag, release title, asset names, package.json, Tauri config, installer, updater manifests, host manifest and the in-client display. Bare `<build>` anywhere is a defect. <!-- req:release-assets-0004 -->

- Tag: `v0.1.<build>`; dev channel `v0.1.<build>-dev`. Release title `Dockflow v0.1.<build>`. <!-- req:release-assets-0005 -->

- `.dev/scripts/release-version.ts` is the single derivation, computed once in the full-history version job; build jobs consume it via `--stamp-version <version>` (never re-derived in a shallow checkout, issue #1905) and stamp every manifest in the CI checkout only. Count-derived stamping refuses a shallow repository, and the updater/host manifests and collected installer filenames are gated against the canonical version before publishing. The release job gates the published asset list against the matrix at that version; a planted mismatch (bare build, legacy class name, missing row) fails before publishing. <!-- req:release-assets-0006 -->

## Trigger contract <!-- req:release-assets-0007 -->

- `workflow_dispatch` (prerelease default true, draft default false, channel stable/dev) creates the tag at the dispatched commit. Dev releases publish automatically on green dev CI. <!-- req:release-assets-0008 -->

- Push of a tag matching `v0.1.<build>` must equal the commit count at that commit or the workflow fails before building. <!-- req:release-assets-0009 -->

- Ordinary pushes/PRs never release. `ci.yml` remains the verify gate. <!-- req:release-assets-0010 -->

- Re-running for the same build re-uploads assets with `--clobber`; it never moves the tag. <!-- req:release-assets-0011 -->

## Asset classes and pairing <!-- req:release-assets-0012 -->

- **Headless** (`dockflow-headless-*`): server only, no UI, for linux/macos/windows x64+arm64 (`.tar.gz`, windows `.zip`). Exposes API + pairing endpoints for brainless clients. Archive: Bun binary, `server.js`, launchers, runtime files, migrations, sidecars, licence, settings schema, resourcepacks, `.env.example`, README, this file. No `dist/`, no web UI. <!-- req:release-assets-0013 -->

<!-- req:release-assets-0049 -->

| Platform | Runner | Target | Assets |
| --- | --- | --- | --- |
| macOS arm64 | macos-15-intel (cross-compile; arm64 runners queue-starve) | aarch64-apple-darwin | `.dmg`, `.app.tar.gz` | <!-- req:release-assets-0050 -->
| macOS x64 | macos-15-intel | x86_64-apple-darwin | `.dmg`, `.app.tar.gz` | <!-- req:release-assets-0038 -->
| Windows x64 | windows-2025 | x86_64-pc-windows-msvc | NSIS `.exe`, `.msi` | <!-- req:release-assets-0039 -->
| Windows arm64 | windows-11-arm | aarch64-pc-windows-msvc | NSIS `.exe`, `.msi` | <!-- req:release-assets-0040 -->
| Linux x64 | ubuntu-24.04 | x86_64-unknown-linux-gnu | `.deb`, `.rpm`, `.AppImage` | <!-- req:release-assets-0041 -->
| Linux arm64 | ubuntu-24.04-arm | aarch64-unknown-linux-gnu | `.deb`, `.rpm`, `.AppImage` | <!-- req:release-assets-0042 -->
- **Integrated** (`dockflow-integrated-*`): server + client in one desktop install (macOS dmg/app, Windows NSIS/MSI, Linux deb/rpm/AppImage, x64+arm64). The native shell spawns the bundled server (embedded Postgres, migrations, loopback API) and the client pairs with it locally and automatically; no server entry to configure. <!-- req:release-assets-0014 -->

- **Brainless** (`dockflow-brainless-*`): client only, no embedded server or database. Desktop as integrated; Android arm64 APK+AAB and x64 APK; iOS arm64 simulator app. Pairs with a remote headless/integrated server; the API base is configurable in the app and persisted in the remote-server registry. <!-- req:release-assets-0015 -->

- Mobile is brainless-only: iOS/Android cannot host the embedded Postgres + Bun server, so no integrated/headless mobile asset exists. <!-- req:release-assets-0016 -->

<!-- req:release-assets-0051 -->

| Platform | Runner | Asset |
| --- | --- | --- |
| Linux x64 | ubuntu-24.04 | `.tar.gz` | <!-- req:release-assets-0043 -->
| Linux arm64 | ubuntu-24.04-arm | `.tar.gz` | <!-- req:release-assets-0044 -->
| macOS arm64 | macos-26 | `.tar.gz` | <!-- req:release-assets-0045 -->
| macOS x64 | macos-15-intel | `.tar.gz` | <!-- req:release-assets-0046 -->
| Windows x64 | windows-2025 | `.zip` | <!-- req:release-assets-0047 -->
| Windows arm64 | windows-11-arm | `.zip` | <!-- req:release-assets-0048 -->
- Asset names: `dockflow-{headless,integrated,brainless}-v0.1.<build>[-dev]-<platform>-<arch>[suffix]`, plus `SHA256SUMS` covering every asset. <!-- req:release-assets-0017 -->

- Headless provisioning: set `DATABASE_URL`, run `./dockflow-migrate`, then `./dockflow-server`. Integrated needs no provisioning. Brainless first run asks for a server origin and persists it. <!-- req:release-assets-0018 -->

- No web-client workaround: pairing is a property of the class, stated above; release notes carry the same three classes and no fallback language. <!-- req:release-assets-0019 -->

## Release job contract <!-- req:release-assets-0020 -->

- Build jobs are read-only; only the release job gets `contents: write` (+ `id-token`/`attestations`). Job matrices come from the canonical matrix via `--github-matrix`. <!-- req:release-assets-0021 -->

- `.dev/scripts/release-checksums.ts` writes sorted `SHA256SUMS` before the matrix gate, because `SHA256SUMS` is itself a required matrix asset and the gate judges the final asset list; publishing runs only after the gate passes. <!-- req:release-assets-0022 -->

- Release notes generate from commit subjects since the previous canonical tag, the asset table, class/pairing install instructions, checksum verification and signing status. <!-- req:release-assets-0023 -->

- Assets get a GitHub build-provenance attestation. Publishing uses the preinstalled `gh` CLI; no new dependencies. <!-- req:release-assets-0024 -->

## Signing and auto-update, per class <!-- req:release-assets-0025 -->

- Brainless desktop updates via signed `latest-brainless.json` (legacy `latest.json` mirrors it for pre-matrix clients); integrated via signed `latest-integrated.json`; headless via signed `host-manifest.json`. Manifests mirror to the rolling `updater`/`updater-dev` release; the native shell selects the endpoint per `update.channel` in Rust (`apps/native/src/native_update.rs`: stable reads `updater`, insider reads `updater-dev`), because the updater plugin's JS API cannot set endpoints and the webview must never supply a manifest URL. No signing secret = no manifest, never an unsigned one. <!-- req:release-assets-0026 -->

- macOS Developer ID + notarisation activate when `APPLE_*` secrets exist; until then Gatekeeper warns. Windows Authenticode activates when `WINDOWS_CERTIFICATE` exists; until then SmartScreen warns. <!-- req:release-assets-0027 -->

- Linux deb/rpm unsigned; AppImage updates through the signed per-class manifest. Headless archives unsigned; verify with `SHA256SUMS` + provenance. <!-- req:release-assets-0028 -->

- Android APK is debug-signed and the AAB unsigned until a release keystore secret exists. iOS is an unsigned simulator build until Apple team signing secrets exist; it is not a device, TestFlight or store build and is never claimed as one. <!-- req:release-assets-0029 -->

## Follow-ups <!-- req:release-assets-0030 -->

- Signing secrets: Apple Developer ID/notarisation + iOS device/TestFlight, Windows Authenticode, Android release keystore (maintainer decision; unsigned releases are fine until then). <!-- req:release-assets-0031 -->

- Production serving setup and hosted instance as future work only; self-hosting is primary. <!-- req:release-assets-0032 -->
- Android release signing activates with a keystore secret; the debug-signed APK is named as such in every release until then. <!-- req:release-assets-0033 -->

- iOS device/TestFlight distribution activates with Apple team signing secrets; the simulator asset is named `-simulator` in every release until then. <!-- req:release-assets-0034 -->

- Integrated first run creates its data directory, embedded Postgres cluster, generated secrets (0600, machine-local) and migrations without user configuration. <!-- req:release-assets-0035 -->

- Brainless first run with no saved server opens the server picker; integrated never does. <!-- req:release-assets-0036 -->

- macOS signing gate: `.dev/scripts/apple-signing.ts` is the one definition of the Apple secret names; the canonical desktop matrix drops macOS rows unless all six `APPLE_*` secrets exist, a partial set fails the release early naming the missing secrets, and when configured Tauri signs, notarises and staples, verified before upload. <!-- req:release-assets-0037 -->

- Desktop bundle outputs are cleared before each Tauri build: the cargo cache restores the whole target directory, and a previous release's bundles must never sit beside this build's for the collect gate to judge. Collection also refuses two bundles mapping to one asset name, naming both. <!-- req:release-assets-0052 -->

- Android builds use the runner image's preset `ANDROID_HOME`/`ANDROID_NDK_HOME` machine environment (mapped to Tauri's `NDK_HOME` in the step, missing SDK/NDK/JDK named); workflow `env:` never re-exports them, because the env context does not contain runner machine variables and the override empties them. <!-- req:release-assets-0053 -->

- The integrated Linux AppImage builds with linuxdeploy `NO_STRIP=true`: the server-bundle sidecars (Bun, embedded Postgres, dugite, sharp) are prebuilt binaries linuxdeploy must not strip. Integrated linux-arm64 AppImage is withheld (deb/rpm only, named loss): linuxdeploy patchelf-sets rpath on the staged server-bundle Bun arm64 binary and its gtk plugin pass then fails `ldd` on it (run 53191437331); brainless linux-arm64 and integrated linux-x64 AppImages build and ship. <!-- req:release-assets-0054 -->

- Client asset collection considers only Tauri bundle outputs — files directly inside a bundle-type directory (`deb/`, `appimage/`, `nsis/`, `macos/`, …). Tauri's downloaded linuxdeploy tool (`appimage/tools/`) and the staged `Dockflow.AppDir/` contents are never bundle outputs and never collide with or substitute for one (issue #1953). <!-- req:release-assets-0055 -->

- A staged server tree (headless archive and integrated resource alike) ships only its own platform/arch native prebuilds: sidecar packages' foreign `prebuilds/` directories are pruned at packaging, so no android/darwin/win32/other-arch ELF reaches an archive or the integrated AppDir, where linuxdeploy would try to deploy its dependencies (issue #1953). <!-- req:release-assets-0056 -->
