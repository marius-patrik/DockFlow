import { checkTomlText } from './check-toml-text';
import { checkWhatsNewText } from './check-whats-new-text';
import { checkYamlText } from './check-yaml-text';
import { isCodePath } from './is-code-path';
import { isTodoPath } from './is-todo-path';
import { isWhatsNewPath } from './is-whats-new-path';
import { type ArtefactFinding, BLOCK_EXTENSIONS } from './merge-artefacts';
import { scanAdjacentDuplicateBlock } from './scan-adjacent-duplicate-block';
import { scanConflictMarkers } from './scan-conflict-markers';
import { scanDuplicateDeclarations } from './scan-duplicate-declarations';
import { scanJson } from './scan-json';
import { scanTodoTable } from './scan-todo-table';

export function scanText(filePath: string, text: string): ArtefactFinding[] {
  const findings = scanConflictMarkers(filePath, text);
  if (isWhatsNewPath(filePath)) findings.push(...checkWhatsNewText(filePath, text));
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.json')) findings.push(...scanJson(filePath, text));
  if (lower.endsWith('.yaml') || lower.endsWith('.yml'))
    findings.push(...checkYamlText(filePath, text));
  if (lower.endsWith('.toml')) findings.push(...checkTomlText(filePath, text));
  if (isTodoPath(filePath)) findings.push(...scanTodoTable(filePath, text));
  if (isCodePath(filePath)) {
    const declarations = scanDuplicateDeclarations(filePath, text);
    // Whats-new entries are object literals whose duplicate keys the
    // stricter whats-new check already reports; do not double-report.
    findings.push(
      ...(isWhatsNewPath(filePath)
        ? declarations.filter((f) => f.rule !== 'duplicate-object-key')
        : declarations),
    );
  }
  if (BLOCK_EXTENSIONS.test(filePath)) findings.push(...scanAdjacentDuplicateBlock(filePath, text));
  return findings;
}
