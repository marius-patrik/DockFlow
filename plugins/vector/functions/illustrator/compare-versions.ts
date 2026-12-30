import { collectNodes } from './collect-nodes';
import type { VersionDiff } from './lifecycle-templates';
import type { VectorDocument } from './model';

export function compareVersions(before: VectorDocument, after: VectorDocument): VersionDiff {
  const names = (doc: VectorDocument) => new Map(collectNodes(doc).map((n) => [n.id, n.name]));
  const a = names(before);
  const b = names(after);
  return {
    objectsBefore: a.size,
    objectsAfter: b.size,
    artboardsBefore: before.artboards.length,
    artboardsAfter: after.artboards.length,
    addedNames: [...b].filter(([id]) => !a.has(id)).map(([, name]) => name),
    removedNames: [...a].filter(([id]) => !b.has(id)).map(([, name]) => name),
    colorModeChanged: before.colorMode !== after.colorMode,
    nameChanged: before.name !== after.name,
  };
}
