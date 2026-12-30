/**
 * Generate GitHub release notes (.agents/notes/requirements/release-assets.md):
 * commit subjects since the previous v<count> tag, asset table,
 * install/run instructions, checksum verification, signing status.
 * Usage:
 *   bun .dev/scripts/release-notes.ts --tag v2348 --assets-dir <dir> --out <file>
 */
import { readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseReleaseTag } from './release-version';

export interface ReleaseAsset {
  name: string;
  bytes: number;
}

export interface ReleaseNotesInput {
  tag: string;
  previousTag: string | null;
  /** Commit subjects, newest first. */
  subjects: string[];
  assets: ReleaseAsset[];
}

const MAX_SUBJECTS = 200;
const repoSlug = process.env.DOCKFLOW_GITHUB_REPO ?? 'marius-patrik/DockFlow';

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['kB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unit = units[0];
  for (const next of units.slice(1)) {
    if (value < 1024) break;
    value /= 1024;
    unit = next;
  }
  return `${value.toFixed(1)} ${unit}`;
}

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

These builds are **unsigned**: no Apple Developer ID/notarisation
(Gatekeeper: right-click → Open on first launch), no Windows
Authenticode (SmartScreen will warn), unsigned Linux packages and
server binaries, and no Tauri auto-updater yet. Checksums and the
provenance attestation above are the integrity story until signing
lands.
`;
}

const root = path.resolve(import.meta.dir, '../..');

function git(args: string[]): string {
  const proc = Bun.spawnSync(['git', ...args], { cwd: root });
  if (proc.exitCode !== 0) {
    throw new Error(`git ${args.join(' ')} failed: ${proc.stderr.toString().trim()}`);
  }
  return proc.stdout.toString().trim();
}

function previousReleaseTag(currentTag: string): string | null {
  const tags = git(['tag', '--list', 'v[0-9]*', '--sort=-v:refname'])
    .split('\n')
    .filter((tag) => parseReleaseTag(tag) !== null && tag !== currentTag);
  return tags[0] ?? null;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const option = (name: string): string => {
    const at = args.indexOf(name);
    const value = at === -1 ? undefined : args[at + 1];
    if (!value) throw new Error(`missing ${name}`);
    return value;
  };
  const tag = option('--tag');
  const assetsDir = option('--assets-dir');
  const out = option('--out');
  const previousTag = previousReleaseTag(tag);
  const range = previousTag ? `${previousTag}..HEAD` : 'HEAD';
  const subjects = git(['log', range, '--format=%s']).split('\n').filter(Boolean);
  const assets = readdirSync(assetsDir)
    .filter((name) => statSync(path.join(assetsDir, name)).isFile())
    .map((name) => ({ name, bytes: statSync(path.join(assetsDir, name)).size }));
  writeFileSync(out, buildReleaseNotes({ tag, previousTag, subjects, assets }));
  console.log(
    `release-notes: ${tag} (${subjects.length} commits${previousTag ? ` since ${previousTag}` : ''}, ${assets.length} assets) -> ${out}`,
  );
}
