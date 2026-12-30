import { classifyProjectFile } from './classify-project-file';
import { hashProjectText } from './hash-project-text';
import type { ProjectDocumentKind } from './project-lifecycle';
import { basename } from './project-lifecycle-basename';
import { semanticDiff } from './semantic-diff';

/**
 * Visual diff summary between two revisions of a sheet/board:
 * semantic node changes grouped for display (added/removed/changed
 * named), plus whether the file is plain-text diffable for git.
 */
export function revisionDiff(
  path: string,
  beforeText: string,
  afterText: string,
): {
  path: string;
  kind: ProjectDocumentKind;
  gitDiffable: boolean;
  identical: boolean;
  added: string[];
  removed: string[];
  changed: string[];
  summary: string;
} {
  const kind = classifyProjectFile(path).kind;
  const gitDiffable = !/\.(zip|png|jpe?g|pdf|step|stp)$/i.test(path);
  const identical = hashProjectText(beforeText) === hashProjectText(afterText);
  if (
    identical ||
    !(kind === 'schematic' || kind === 'board' || kind === 'symbol-library' || kind === 'footprint')
  ) {
    return {
      path,
      kind,
      gitDiffable,
      identical,
      added: [],
      removed: [],
      changed: identical ? [] : [basename(path)],
      summary: identical ? 'identical' : 'content changed (text diff)',
    };
  }
  const diff = semanticDiff(beforeText, afterText);
  const added = diff.added;
  const removed = diff.removed;
  const changed = diff.changed.map((entry) => entry.key);
  return {
    path,
    kind,
    gitDiffable,
    identical: added.length + removed.length + changed.length === 0,
    added,
    removed,
    changed,
    summary: `${added.length} added, ${removed.length} removed, ${changed.length} changed`,
  };
}
