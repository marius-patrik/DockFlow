import { type ArtefactFinding, CONFLICT_MARKER } from './merge-artefacts';

export function scanConflictMarkers(filePath: string, text: string): ArtefactFinding[] {
  const findings: ArtefactFinding[] = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!.replace(/\r$/, '');
    if (CONFLICT_MARKER.test(line)) {
      findings.push({
        rule: 'conflict-marker',
        path: filePath,
        line: i + 1,
        detail: `unresolved merge conflict marker: ${line.slice(0, 40)}`,
      });
    }
  }
  return findings;
}
