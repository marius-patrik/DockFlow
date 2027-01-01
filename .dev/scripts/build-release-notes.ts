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
    /^dockflow-client-.*-macos-(arm64|x64)\.dmg$/.test(asset.name),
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

  return `Dockflow ${input.tag} — version is the commit count, so it only ever increases.

## Changes${since}

${changes}

## Assets

| Asset | Size |
| --- | --- |
${assetRows}

Client assets are the Tauri desktop app; server assets are the Bun
server bundle with its Bun runtime (web client in \`dist/\`, served same-origin);
\`dockflow-web-*\` is the static web client on its own.

## Run the server

Extract the server archive for your platform, copy \`.env.example\` to
\`.env\` and fill it in (database URL, auth secret), then from the
extracted directory:

\`\`\`sh
./dockflow-server          # Windows: .\\dockflow-server.cmd
\`\`\`

It serves the web client and API on \`http://127.0.0.1:3001\`
(\`API_PORT\` overrides). Keep \`node_modules/\`, \`bun\` and \`server.js\` together —
they carry the native sidecars (file watcher, image/git/search
binaries, embedded Postgres). External tools (pandoc, typst, ffmpeg,
yt-dlp, ngspice, gh) are not bundled; features using them need them
installed separately.

## Install the client

${macosInstall}
- Windows: run the NSIS \`.exe\` (or install the \`.msi\`).
- Linux: install the \`.deb\`/\`.rpm\`, or run the \`.AppImage\`.

The desktop client does not yet pair with a server (its API base is
not configurable yet) — use the server archive's web client for a
working end-to-end install.

## Verify downloads

\`\`\`sh
sha256sum -c SHA256SUMS    # macOS: shasum -a 256 -c SHA256SUMS
\`\`\`

Assets also carry a GitHub build-provenance attestation
(\`gh attestation verify <asset> --repo ${repoSlug}\`).

## Signing status

${macosSigning} Windows builds have no Authenticode signature yet
(SmartScreen will warn); Linux packages and server binaries are
unsigned. Tauri updater bundles are minisign-signed and verified
against the pubkey in the app before install. Checksums and the
provenance attestation above cover the rest.
`;
}
