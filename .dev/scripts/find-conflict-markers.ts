import type { MergeArtefactFinding } from './merge-artefacts';
import { scanConflictMarkers } from './scan-conflict-markers';

export function findConflictMarkers(filePath: string, text: string): MergeArtefactFinding[] {
  return scanConflictMarkers(filePath, text);
}
