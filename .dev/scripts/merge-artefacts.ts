/**
 * Merge-artefact gate (.agents/requirements/autonomy.md item 17, TODO row 108):
 * deterministic, no-dependency check for the failure mode parallel
 * slices keep producing — a merge that "succeeded" but left fused
 * content behind. Recurring examples: conflict markers committed in a
 * panel, two whats-new entries fused into one object (losing a
 * date/title), and profile JSON fused into invalid JSON or duplicate
 * keys (the later value silently wins, so the loss is invisible at
 * runtime).
 *
 *   bun .dev/scripts/merge-artefacts.ts            tracked files (git ls-files)
 *   bun .dev/scripts/merge-artefacts.ts --staged   staged files only
 *   bun .dev/scripts/merge-artefacts.ts <path>...  named files, cwd-relative
 *   bun .dev/scripts/merge-artefacts.ts --json
 *
 * Verify runs the tracked-files mode. Findings print rule + path +
 * line + detail; exit 1 on any finding. There is no baseline: a merge
 * artefact is never intentional, so the fix is always to split/union
 * the fused content properly, never to allowlist it. Binary files
 * (NUL byte / known binary extension) and files over 5 MB are
 * skipped. A marker example in docs must be indented or fenced
 * mid-line: a line that is exactly a marker is a finding.
 *
 * Beyond markers, fused whats-new entries and duplicate JSON keys,
 * the gate catches the other silent-loss fusions: duplicate YAML /
 * TOML keys (settings/profile layers are YAML — later value wins),
 * duplicate TODO table rows, an exactly repeated adjacent block,
 * and (in `merge-artefacts-code.ts`) duplicate declarations, import
 * bindings, exports, object keys/methods and switch cases in TS/JS.
 * `scanText` is the single dispatch every entry point shares, so
 * the CLI, verify and autonomy-smoke can never drift apart.
 *
 * Two naming families share one implementation each: the `scan*`
 * names (autonomy-smoke, unit tests) and the `find*`/`check*` names
 * (unit tests, `scanMergeArtefacts`). `scanWhatsNew` reports fused
 * entries at the entry line; `checkWhatsNewText` is the stricter
 * token-level check (orphan strings, unknown/empty/bad-date fields,
 * verbatim-duplicated entries) used by `scanText` and the CLI.
 */

import { existsSync } from 'node:fs';
import path from 'node:path';
import { scanMergeArtefacts } from './scan-merge-artefacts';

function gitFiles(args: string[], cwd: string): string[] {
  const proc = Bun.spawnSync(['git', ...args], { cwd, stdout: 'pipe', stderr: 'pipe' });
  if (proc.exitCode !== 0) {
    console.error(new TextDecoder().decode(proc.stderr));
    process.exit(2);
  }
  return new TextDecoder()
    .decode(proc.stdout)
    .split('\0')
    .filter((f) => f && existsSync(path.join(cwd, f)));
}

export interface ArtefactFinding {
  rule: string;
  path: string;
  line: number;
  detail: string;
}

/** Alias kept for the `find*`/`check*` API family; same shape. */
export type MergeArtefactFinding = ArtefactFinding;

export const WHATS_NEW_PATH = 'packages/client/src/lib/help/whats-new.ts';

export const MAX_BYTES = 5 * 1024 * 1024;

export const BINARY_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.ico',
  '.icns',
  '.svgz',
  '.woff',
  '.woff2',
  '.ttf',
  '.otf',
  '.eot',
  '.mp3',
  '.mp4',
  '.wav',
  '.ogg',
  '.webm',
  '.pdf',
  '.zip',
  '.gz',
  '.xz',
  '.bz2',
  '.7z',
  '.wasm',
  '.node',
  '.dylib',
  '.dll',
  '.so',
  '.exe',
  '.bin',
  '.db',
  '.sqlite',
]);

// text.
export const CONFLICT_MARKER =
  /^(<{7}(?:\s|$|[\w])|[|]{7}(?:\s|$|[\w])|={7}[ \t]*$|>{7}(?:\s|$|[\w]))/;

// string where a key belongs (the orphaned title).
export interface Token {
  kind: 'string' | 'ident' | 'punct';
  value: string;
  line: number;
}

export const WHATS_NEW_KEYS = new Set(['date', 'title', 'surface', 'target']);

export const WHATS_NEW_REQUIRED = ['date', 'title', 'surface'];

export type AddFinding = (rule: string, line: number, detail: string) => void;

// code (variants, JSX sections, CSS themes all repeat legitimately).
export const BLOCK_LINES = 6;

export const TRIVIAL_LINE = new Set(['}', '},', '];', ');', '{', '}, {', ']', ')', ');', '</div>']);

// --- Scan ------------------------------------------------------------------
export const BLOCK_EXTENSIONS =
  /\.(?:ts|tsx|js|jsx|mts|cts|mjs|cjs|css|md|ya?ml|json|toml|html|txt|sh)$/i;

if (import.meta.main) {
  const args = process.argv.slice(2);
  const asJson = args.includes('--json');
  const explicit = args.filter((a) => a !== '--json' && a !== '--staged');
  const repoRoot = path.resolve(import.meta.dir, '../..');
  let root = repoRoot;
  let files = explicit;
  if (explicit.length === 0 && args.includes('--staged')) {
    files = gitFiles(['diff', '--cached', '--name-only', '-z', '--diff-filter=ACMR'], repoRoot);
  } else if (explicit.length === 0) {
    files = gitFiles(['ls-files', '-z'], repoRoot);
  } else {
    root = process.cwd();
  }
  const findings = scanMergeArtefacts(root, files);
  if (asJson) {
    console.log(JSON.stringify({ files: files.length, scanned: files.length, findings }, null, 2));
  } else if (findings.length === 0) {
    console.log(`merge-artefacts: clean (${files.length} files checked)`);
  } else {
    for (const f of findings) console.log(`${f.path}:${f.line} [${f.rule}] ${f.detail}`);
    console.log(
      `merge-artefacts: ${findings.length} finding(s) in ${files.length} files — split/union the fused content, never allowlist`,
    );
  }
  process.exit(findings.length ? 1 : 0);
}
