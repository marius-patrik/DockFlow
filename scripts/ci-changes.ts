/**
 * CI change classifier: is this run docs-only?
 *
 * Docs-only runs take the fast path in .github/workflows/ci.yml:
 * only the dependency-free `docs` verify shard (presence/freshness,
 * parity counts, ratchets, docs drift, secret scan, merge
 * artefacts) plus the Verify aggregator; the heavy shards and the
 * Typecheck/Lint/Format/Dead code jobs are skipped. That is safe
 * because every changed file is Markdown: Biome ignores **\/*.md,
 * no code imports a .md file, and the docs shard still runs every
 * gate a Markdown change can break (TODO-table placement/uniqueness
 * and AGENTS.md line ratchet included).
 *
 * Fail-safe by construction: anything unknown — workflow_dispatch,
 * missing/zero base, compare API error, diverged history, 300+
 * files (compare API cap), a symlinked .md — classifies as NOT
 * docs-only and full CI runs. This script never fails the run.
 *
 * Env in: EVENT_NAME, BASE_SHA, HEAD_SHA, GITHUB_REPOSITORY,
 * GH_TOKEN. Out: docs_only=true|false appended to $GITHUB_OUTPUT.
 */
import { appendFileSync, lstatSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dir, '..');

/** Pure rule: non-empty and every path is a Markdown file. */
export function isDocsOnly(files: string[]): boolean {
  return files.length > 0 && files.every((f) => f.toLowerCase().endsWith('.md'));
}

/** A symlinked .md could retarget at non-doc content; never fast-path it. */
export function hasSymlink(files: string[], baseDir: string = root): boolean {
  return files.some((f) => {
    try {
      return lstatSync(path.join(baseDir, f)).isSymbolicLink();
    } catch {
      return false; // deleted file: nothing to retarget
    }
  });
}

async function compareFiles(repo: string, base: string, head: string): Promise<string[] | null> {
  // --jq flattens to TSV: first line "status\tfileCount", then one
  // "filename\tpreviousFilename" line per changed file.
  const proc = Bun.spawn(
    [
      'gh',
      'api',
      `repos/${repo}/compare/${base}...${head}`,
      '--jq',
      '"\\(.status)\\t\\(.files | length)", (.files[]? | [.filename, (.previous_filename // "")] | @tsv)',
    ],
    { stdout: 'pipe', stderr: 'pipe' },
  );
  const [out, code] = await Promise.all([new Response(proc.stdout).text(), proc.exited]);
  if (code !== 0) return null;
  const [header, ...lines] = out.trim().split('\n');
  const [status, count] = (header ?? '').split('\t');
  if (status !== 'ahead' && status !== 'identical') return null;
  // The compare API caps the file list at 300; at the cap the list
  // may be truncated, so a huge change never fast-paths.
  if (Number(count) >= 300) return null;
  return lines.flatMap((line) => line.split('\t').filter(Boolean));
}

if (import.meta.main) {
  const { EVENT_NAME, BASE_SHA, HEAD_SHA, GITHUB_REPOSITORY, GITHUB_OUTPUT } = process.env;
  let docsOnly = false;
  let reason = 'full CI';
  try {
    if (EVENT_NAME === 'workflow_dispatch') {
      reason = 'workflow_dispatch always runs full CI';
    } else if (!BASE_SHA || !HEAD_SHA || !GITHUB_REPOSITORY || /^0+$/.test(BASE_SHA)) {
      reason = 'missing base/head/repository';
    } else {
      const files = await compareFiles(GITHUB_REPOSITORY, BASE_SHA, HEAD_SHA);
      if (files === null) {
        reason = 'compare unavailable, diverged, or 300+ files';
      } else if (!isDocsOnly(files)) {
        reason = `${files.length} changed file(s), not all Markdown`;
      } else if (hasSymlink(files)) {
        reason = 'changed Markdown includes a symlink';
      } else {
        docsOnly = true;
        reason = `${files.length} Markdown file(s) only: ${files.join(', ')}`;
      }
    }
  } catch (e) {
    reason = `classifier error (${String(e)})`;
  }
  console.log(`docs_only=${docsOnly} — ${reason}`);
  if (GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT, `docs_only=${docsOnly}\n`);
}
