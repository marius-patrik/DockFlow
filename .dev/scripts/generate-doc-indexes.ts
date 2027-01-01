/**
 * Generate the `.agents/` directory indexes from the directories
 * themselves (issue #1730, formulation A: a hand-maintained index is
 * a second definition of the directory, and it drifts — the plans
 * index said 126 plans while 127 files existed, with
 * `oauth-grants.md` unlinked).
 *
 * Each index README keeps its hand-written prose (retention rules,
 * curated entry points, shared rules) outside a generated block:
 *
 *   <!-- generated-index:start -->
 *   ...derived from the directory listing + frontmatter/H1/status...
 *   <!-- generated-index:end -->
 *
 * This script owns only the block between the markers. Adding,
 * removing or retitling a document is one edit to that document;
 * the index follows by regeneration, never by a parallel hand edit.
 *
 *   bun run docs:index              regenerate (no-op when current)
 *   bun run docs:index -- --check   exit 1 when an index has drifted
 *
 * `--check` is wired into the verify docs shard (`.dev/scripts/
 * verify.ts`), which is dependency-free; so is this script (node
 * builtins only). A directory that no longer exists is skipped, not
 * recreated: deleting a whole directory (plans conversion) deletes
 * its index with it and this gate stays green. A README that exists
 * without markers fails closed, naming the file.
 *
 * Writes are atomic (temp file + rename) and a no-change
 * regeneration writes nothing, mirroring generate-plugin-index.ts.
 */
import { existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dir, '../..');

export const GENERATED_INDEX_START = '<!-- generated-index:start -->';
export const GENERATED_INDEX_END = '<!-- generated-index:end -->';

/** Index directories, relative to the repo root, in render order. */
export const DOC_INDEX_DIRS = [
  '.agents/plans',
  '.agents/requirements',
  '.agents/decisions',
  '.agents/skills',
  '.agents/agents',
] as const;

export interface DocEntry {
  /** File name within the directory, e.g. `oauth-grants.md`. */
  file: string;
  /** Frontmatter `title`, else the first H1, else the file stem. */
  title: string;
  /** Flat frontmatter key/value pairs (empty when absent). */
  frontmatter: Record<string, string>;
  /** Document body after any frontmatter block. */
  body: string;
}

/** Parse a flat `key: value` frontmatter block; no YAML nesting. */
export function parseFrontmatter(text: string): {
  frontmatter: Record<string, string>;
  body: string;
} {
  if (!text.startsWith('---\n')) return { frontmatter: {}, body: text };
  const end = text.indexOf('\n---\n', 4);
  if (end === -1) return { frontmatter: {}, body: text };
  const frontmatter: Record<string, string> = {};
  for (const line of text.slice(4, end).split('\n')) {
    const match = /^([\w-]+):\s*(.*)$/.exec(line);
    if (match?.[1]) frontmatter[match[1]] = (match[2] ?? '').trim();
  }
  return { frontmatter, body: text.slice(end + 5) };
}

/**
 * Requirements rows carry `<!-- req:<slug>-<number> -->` id carriers on
 * their first line, H1 included. An index entry is a projection of the
 * document, not the row itself: copying the carrier into the index
 * duplicates the id (the generated block carries no req ids — see
 * requirements-rows.ts), so strip carriers from every rendered field.
 */
export function stripReqIdCarriers(text: string): string {
  return text.replace(/\s*<!-- req:[a-z0-9-]+ -->/g, '').trim();
}

export function parseDocEntry(file: string, text: string): DocEntry {
  const { frontmatter, body } = parseFrontmatter(text);
  const h1 = /^#\s+(.+)$/m.exec(body)?.[1]?.trim();
  const title = stripReqIdCarriers(frontmatter.title || h1 || file.replace(/\.md$/, ''));
  return { file, title, frontmatter, body };
}

/** Every indexable document in a directory, sorted by file name. */
export function readDocEntries(dir: string): DocEntry[] {
  return readdirSync(dir)
    .filter((file) => file.endsWith('.md') && file !== 'README.md')
    .sort()
    .map((file) => parseDocEntry(file, readFileSync(path.join(dir, file), 'utf8')));
}

function escapeLinkText(text: string): string {
  return text.replaceAll('[', '\\[').replaceAll(']', '\\]');
}

function escapeTableCell(text: string): string {
  return text.replaceAll('|', '\\|').replaceAll('\n', ' ');
}

/** First sentence of a collapsed paragraph. */
export function firstSentence(text: string): string {
  const end = text.indexOf('. ');
  return (end === -1 ? text : text.slice(0, end + 1)).trim();
}

/**
 * Opening description after the H1: the first prose paragraph, or
 * the first bullet when the document opens with a list, reduced to
 * its first sentence so index tables stay one line per document.
 */
export function firstParagraph(body: string): string {
  const lines = body.split('\n');
  const start = lines.findIndex((line) => line.startsWith('# '));
  const paragraph: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (line.trim() === '') {
      if (paragraph.length > 0) break;
      continue;
    }
    if (line.startsWith('#')) break;
    // A second bullet starts a new item, not this description.
    if (paragraph.length > 0 && /^[-*]\s+/.test(line)) break;
    paragraph.push(line.trim());
  }
  return stripReqIdCarriers(firstSentence(paragraph.join(' ').replace(/^[-*]\s+/, '')));
}

/**
 * Plans/requirements: complete index grouped by file-name family
 * (first hyphen segment), so every retained file is linked exactly
 * once and the count is derived, never restated by hand.
 */
export function renderGroupedIndex(entries: DocEntry[]): string {
  const families = new Map<string, DocEntry[]>();
  for (const entry of entries) {
    const family = entry.file.replace(/\.md$/, '').split('-')[0] ?? entry.file;
    families.set(family, [...(families.get(family) ?? []), entry]);
  }
  const lines = [`${entries.length} documents, generated from this directory.`, ''];
  for (const [family, members] of [...families.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    lines.push(`### ${family} (${members.length})`, '');
    for (const entry of members) {
      const status = entry.frontmatter.status
        ? ` — status: ${stripReqIdCarriers(entry.frontmatter.status)}`
        : '';
      lines.push(`- [${entry.file}](${entry.file}) — ${escapeLinkText(entry.title)}${status}`);
    }
    lines.push('');
  }
  return lines.join('\n').trimEnd();
}

/** Decisions: title from the H1, status/amendments from the ADR body. */
export function renderDecisionsIndex(entries: DocEntry[]): string {
  return entries
    .map((entry) => {
      const statusLines: string[] = [];
      let inStatus = false;
      for (const line of entry.body.split('\n')) {
        const statusStart = /^-?\s*Status:\s*(.*)$/.exec(line);
        if (statusStart) {
          inStatus = true;
          statusLines.push(statusStart[1] ?? '');
        } else if (
          inStatus &&
          line.trim() !== '' &&
          !line.startsWith('- ') &&
          !line.startsWith('#')
        ) {
          statusLines.push(line.trim());
        } else if (inStatus) {
          break;
        }
      }
      const status = stripReqIdCarriers(firstSentence(statusLines.join(' '))).replace(/\.$/, '');
      const amendments = [...entry.body.matchAll(/^## Amendment \((\d{4}-\d{2}-\d{2})\)/gm)].map(
        (match) => match[1] ?? '',
      );
      const amended = amendments.length > 0 ? ` — amended ${amendments.sort().at(-1)}` : '';
      const suffix = status ? ` — ${status}${amended}` : amended;
      return `- [${escapeLinkText(entry.title)}](${entry.file})${suffix}`;
    })
    .join('\n');
}

/** Skills: frontmatter title plus the skill's own opening paragraph. */
export function renderSkillsIndex(entries: DocEntry[]): string {
  const lines = ['| Skill | Title | How |', '|---|---|---|'];
  for (const entry of entries) {
    const stem = entry.file.replace(/\.md$/, '');
    lines.push(
      `| [${stem}](${entry.file}) | ${escapeTableCell(entry.title)} | ${escapeTableCell(firstParagraph(entry.body))} |`,
    );
  }
  return lines.join('\n');
}

/** Agent roles: frontmatter title/role plus the skills each role links. */
export function renderAgentsIndex(entries: DocEntry[]): string {
  const lines = ['| Role | Title | Owns | Skills |', '|---|---|---|---|'];
  for (const entry of entries) {
    const stem = entry.file.replace(/\.md$/, '');
    const skillsLine = /^Skills:\s*([\s\S]*?)\n\n/m.exec(entry.body)?.[1] ?? '';
    const skills = [...skillsLine.matchAll(/\[([^\]]+)\]\(([^)]+)\)/g)]
      .map((match) => `[${match[1]}](${match[2]})`)
      .join(', ');
    lines.push(
      `| [${stem}](${entry.file}) | ${escapeTableCell(entry.title)} | ${escapeTableCell(entry.frontmatter.role ?? '')} | ${escapeTableCell(skills)} |`,
    );
  }
  return lines.join('\n');
}

const RENDERERS: Record<string, (entries: DocEntry[]) => string> = {
  '.agents/plans': renderGroupedIndex,
  '.agents/requirements': renderGroupedIndex,
  '.agents/decisions': renderDecisionsIndex,
  '.agents/skills': renderSkillsIndex,
  '.agents/agents': renderAgentsIndex,
};

/** Replace the generated block in one README; fail closed on no markers. */
export function spliceGeneratedIndex(readmePath: string, current: string, block: string): string {
  const start = current.indexOf(GENERATED_INDEX_START);
  const end = current.indexOf(GENERATED_INDEX_END);
  if (start === -1 || end === -1 || end < start) {
    throw new Error(
      `${readmePath}: missing ${GENERATED_INDEX_START} / ${GENERATED_INDEX_END} markers; ` +
        'add them around the index block so it can be generated',
    );
  }
  return `${current.slice(0, start + GENERATED_INDEX_START.length)}\n\n${block}\n\n${current.slice(end)}`;
}

/**
 * Render every index README under `repoRoot`. Directories that do
 * not exist are skipped (their index was deleted with them).
 */
export function renderDocIndexes(repoRoot: string): Map<string, string> {
  const files = new Map<string, string>();
  for (const dir of DOC_INDEX_DIRS) {
    const absoluteDir = path.join(repoRoot, dir);
    if (!existsSync(absoluteDir)) continue;
    const readmeRelative = `${dir}/README.md`;
    const readmeAbsolute = path.join(repoRoot, readmeRelative);
    if (!existsSync(readmeAbsolute)) {
      throw new Error(`${readmeRelative}: directory exists but its index README is missing`);
    }
    const render = RENDERERS[dir];
    if (!render) throw new Error(`${dir}: no index renderer registered`);
    const block = render(readDocEntries(absoluteDir));
    files.set(
      readmeRelative,
      spliceGeneratedIndex(readmeRelative, readFileSync(readmeAbsolute, 'utf8'), block),
    );
  }
  return files;
}

if (import.meta.main) {
  const check = process.argv.includes('--check');
  const files = renderDocIndexes(root);
  const drifted: string[] = [];
  for (const [relative, content] of files) {
    const absolute = path.join(root, relative);
    if (readFileSync(absolute, 'utf8') === content) continue;
    drifted.push(relative);
    if (!check) {
      const temp = `${absolute}.tmp-${process.pid}`;
      writeFileSync(temp, content);
      renameSync(temp, absolute);
    }
  }
  if (check && drifted.length > 0) {
    console.error(
      `generated doc indexes have drifted: ${drifted.join(', ')} — run \`bun run docs:index\``,
    );
    process.exit(1);
  }
  console.log(
    drifted.length === 0
      ? `generated doc indexes are current (${files.size} indexes)`
      : `generated doc indexes written: ${drifted.join(', ')}`,
  );
}
