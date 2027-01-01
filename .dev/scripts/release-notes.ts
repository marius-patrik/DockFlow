/**
 * Generate GitHub release notes (.agents/requirements/release-assets.md):
 * commit subjects since the previous v<version> tag, asset table,
 * install/run instructions, checksum verification, signing status.
 * Usage:
 *   bun .dev/scripts/release-notes.ts --tag v0.1.2348 --assets-dir <dir> --out <file>
 */
import { readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { buildReleaseNotes } from './build-release-notes';
import { parseReleaseTag } from './parse-release-tag';
import { git } from './release-notes-git';

function previousReleaseTag(currentTag: string): string | null {
  const tags = git(['tag', '--list', 'v[0-9]*', '--sort=-v:refname'])
    .split('\n')
    .filter((tag) => parseReleaseTag(tag) !== null && tag !== currentTag);
  return tags[0] ?? null;
}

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

export const MAX_SUBJECTS = 200;

export const repoSlug = process.env.DOCKFLOW_GITHUB_REPO ?? 'marius-patrik/DockFlow';

export const root = path.resolve(import.meta.dir, '../..');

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
