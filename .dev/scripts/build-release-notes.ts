import { APPLE_SIGNING_SECRETS } from './apple-signing';
import { formatBytes } from './format-bytes';
import { MAX_SUBJECTS, type ReleaseNotesInput, repoSlug } from './release-notes';

export function buildReleaseNotes(input: ReleaseNotesInput): string {
  const shown = input.subjects.slice(0, MAX_SUBJECTS);
  const changes =
    input.subjects.length === 0
      ? '_No commits since the previous release._'
      : [
          ...shown.map((subject) => `- ${subject}`),
          ...(input.subjects.length > shown.length
            ? [`- …and ${input.subjects.length - shown.length} more commits`]
            : []),
        ].join('\n');
  const since = input.previousTag ? ` since ${input.previousTag}` : '';
  // Signing status derives from the assets actually published: the
  // release gate (.dev/scripts/apple-signing.ts, #1944) withholds
  // macOS client assets entirely until Developer ID signing +
  // notarisation are configured, and verifies them before upload
  // when they are, so presence of a macOS client asset is the proof.
  const hasMacosClient = input.assets.some((asset) =>
    /^dockflow-(integrated|brainless)-.*-macos-(arm64|x64)\.dmg$/.test(asset.name),
  );
  const macosInstall = hasMacosClient
    ? '- macOS: open the `.dmg`, drag Dockflow to Applications.'
    : '- macOS: no client asset in this release (see Signing status).';
  const macosSigning = hasMacosClient
    ? 'The macOS client is Developer ID signed, notarised and ' +
      'stapled (app and DMG), verified with codesign/spctl/stapler ' +
      'in the release workflow before upload.'
    : 'No macOS client asset is published: Apple Developer ID ' +
      'signing + notarisation are not configured, and an unsigned ' +
      'macOS bundle is refused by Gatekeeper as "damaged", so it is ' +
      'withheld rather than shipped broken. It publishes once these ' +
      `repository secrets exist: ${APPLE_SIGNING_SECRETS.join(', ')}.`;
  const assetRows = [...input.assets]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((asset) => `| \`${asset.name}\` | ${formatBytes(asset.bytes)} |`)
    .join('\n');

  return `Dockflow ${input.tag} — version 0.1.<build>, build is the commit count.

## Changes${since}

${changes}

## Assets

| Asset | Size |
| --- | --- |
${assetRows}

Three asset classes (canonical matrix:
\`.dev/scripts/release-asset-matrix.ts\`):

- \`dockflow-headless-*\` — server only, no UI. Exposes pairing for
  brainless clients.
- \`dockflow-integrated-*\` — server + client in one desktop install.
  Pairs with its bundled local server automatically.
- \`dockflow-brainless-*\` — client only (desktop, Android, iOS), no
  embedded server or database. Pairs with a remote server; the API
  base is configurable in the app and persisted.

Version \`0.1.<build>\` is identical in the tag, these asset names,
the installer and the version shown inside the client.

## Run headless

Extract the headless archive for your platform, copy \`.env.example\`
to \`.env\` and fill it in (database URL, auth secret), then:

\`\`\`sh
./dockflow-server          # Windows: .\\dockflow-server.cmd
\`\`\`

It serves the API and pairing endpoints on \`http://127.0.0.1:3001\`
(\`API_PORT\` overrides) and no web UI. Keep \`node_modules/\`, \`bun\`
and \`server.js\` together — they carry the native sidecars. External
tools (pandoc, typst, ffmpeg, yt-dlp, ngspice, gh) are not bundled.

## Install integrated or brainless

${macosInstall}
- Windows: run the NSIS \`.exe\` (or install the \`.msi\`).
- Linux: install the \`.deb\`/\`.rpm\`, or run the \`.AppImage\`.
- Android: install the \`.apk\` (debug-signed until a release keystore
  exists). iOS: simulator \`.app\` only until Apple signing exists —
  not a store/TestFlight build.

Integrated needs no server setup. Brainless asks for a server on
first run; add your headless/integrated server origin there and it
persists.

## Verify downloads

\`\`\`sh
sha256sum -c SHA256SUMS    # macOS: shasum -a 256 -c SHA256SUMS
\`\`\`

Assets also carry a GitHub build-provenance attestation
(\`gh attestation verify <asset> --repo ${repoSlug}\`).

## Signing status

${macosSigning} Windows builds have no Authenticode signature yet
(SmartScreen will warn); Linux packages and headless binaries are
unsigned; Android is debug-signed and iOS an unsigned simulator
build. Desktop auto-update is signed per class
(\`latest-brainless.json\` / \`latest-integrated.json\`) and verified
against the pubkey in the app before install. Checksums and the
provenance attestation above cover the rest.
`;
}
