import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { isTodoPath } from './is-todo-path';
import { isWhatsNewPath } from './is-whats-new-path';
import { BINARY_EXTENSIONS, MAX_BYTES, type MergeArtefactFinding } from './merge-artefacts';
import { scanText } from './merge-artefacts-scan-text';
import { todoItemKey } from './todo-item-key';
import { todoRowNumber } from './todo-row-number';
import { parseTodoRows } from './todo-table-parse-todo-rows';
import { whatsNewEntrySignatures } from './whats-new-entry-signatures';

export function scanMergeArtefacts(root: string, relPaths: string[]): MergeArtefactFinding[] {
  const findings: MergeArtefactFinding[] = [];
  for (const relPath of relPaths) {
    const absPath = path.join(root, relPath);
    if (!existsSync(absPath)) {
      findings.push({ rule: 'missing-file', path: relPath, line: 0, detail: 'file not found' });
      continue;
    }
    if (BINARY_EXTENSIONS.has(path.extname(relPath).toLowerCase())) continue;
    if (path.basename(relPath) === 'bun.lock') continue;
    const stat = statSync(absPath);
    if (!stat.isFile() || stat.size > MAX_BYTES) continue; // e.g. PLAN.md -> .agents/PLAN.md symlink
    const buffer = readFileSync(absPath);
    if (buffer.includes(0)) continue;
    findings.push(...scanText(relPath, buffer.toString('utf8')));
  }
  // Cross-part verbatim duplicates: per-file checks cannot see an entry
  // union-merged into a second part file.
  const seenSignatures = new Map<string, string>();
  for (const relPath of relPaths.filter(isWhatsNewPath)) {
    const absPath = path.join(root, relPath);
    if (!existsSync(absPath)) continue;
    for (const { signature, line } of whatsNewEntrySignatures(readFileSync(absPath, 'utf8'))) {
      const firstAt = seenSignatures.get(signature);
      if (firstAt && !firstAt.startsWith(`${relPath}:`))
        findings.push({
          rule: 'whats-new-duplicate-entry',
          path: relPath,
          line,
          detail: `identical date/title/surface to entry at ${firstAt} (union merge kept both copies?)`,
        });
      else if (!firstAt) seenSignatures.set(signature, `${relPath}:${line}`);
    }
  }
  // Cross-file PLAN duplicates: numbers and items are globally unique
  // across PLAN sections (and legacy split files on old branches).
  const seenRows = new Map<string, string>();
  // Root PLAN.md symlinks .agents/PLAN.md: one canonical file, scanned once.
  const planPaths = relPaths.filter(isTodoPath).filter((p) => p !== 'PLAN.md');
  for (const relPath of planPaths) {
    const absPath = path.join(root, relPath);
    if (!existsSync(absPath)) continue;
    for (const row of parseTodoRows(readFileSync(absPath, 'utf8'))) {
      for (const [kind, key] of [
        ['number', todoRowNumber(row.cells)],
        ['item', todoItemKey(row.cells[0]!)],
      ] as const) {
        const seenKey = `${kind}:${key}`;
        const firstAt = seenRows.get(seenKey);
        if (firstAt && !firstAt.startsWith(`${relPath}:`))
          findings.push({
            rule: `todo-duplicate-${kind}`,
            path: relPath,
            line: row.line,
            detail: `row ${kind} also used at ${firstAt} (unique across PLAN sections)`,
          });
        else if (!firstAt) seenRows.set(seenKey, `${relPath}:${row.line}`);
      }
    }
  }
  return findings;
}
