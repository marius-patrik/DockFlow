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

- macOS: open the \`.dmg\`, drag Dockflow to Applications.
- Windows: run the NSIS \`.exe\` (or install the \`.msi\`).
- Linux: install the \`.deb\`/\`.rpm\`, or run the \`.AppImage\`.

On first run the desktop client asks which server to pair with:
choose the local server (\`http://127.0.0.1:3001\` by default) or add
a remote server by its origin, then sign in on that server. The
choice is saved on the client and reconnected on later launches;
switch or add servers any time from the server switcher.

## Verify downloads

\`\`\`sh
sha256sum -c SHA256SUMS    # macOS: shasum -a 256 -c SHA256SUMS
\`\`\`

Assets also carry a GitHub build-provenance attestation
(\`gh attestation verify <asset> --repo ${repoSlug}\`).

## Signing status

These builds are **unsigned**: no Apple Developer ID/notarisation
(Gatekeeper: right-click → Open on first launch), no Windows
Authenticode (SmartScreen will warn), unsigned Linux packages and
server binaries, and no Tauri auto-updater yet. Checksums and the
provenance attestation above are the integrity story until signing
lands.
`;
}
