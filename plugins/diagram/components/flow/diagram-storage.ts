import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import {
  DEFAULT_DIAGRAM_CODE,
  DEFAULT_DIAGRAM_NAME,
} from '@dockflow/plugin-diagram/functions/mermaid-lang';
import type { DiagramItem } from './diagram-item';

export const LOCAL_KEY = 'dockflow-diagrams';

export function newDiagramKey(): string {
  return Math.random().toString(36).slice(2, 10);
}

export const BLANK_DIAGRAM_CODE = 'flowchart TD\n';

export function blankDiagram(): DiagramItem {
  return {
    key: newDiagramKey(),
    serverId: null,
    name: 'Untitled diagram',
    code: BLANK_DIAGRAM_CODE,
    updatedAt: new Date().toISOString(),
  };
}

export function isUntouchedSample(item: DiagramItem): boolean {
  return item.name === DEFAULT_DIAGRAM_NAME && item.code === DEFAULT_DIAGRAM_CODE;
}

export function isUntouchedBlank(item: DiagramItem): boolean {
  return (
    item.serverId === null && item.name === 'Untitled diagram' && item.code === BLANK_DIAGRAM_CODE
  );
}

export function loadLocalDiagrams(): { diagrams: DiagramItem[]; currentKey: string | null } {
  try {
    const raw = readScopedMirror(LOCAL_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as {
        diagrams?: DiagramItem[];
        currentKey?: string | null;
      };
      if (Array.isArray(parsed.diagrams) && parsed.diagrams.length > 0) {
        const diagrams = parsed.diagrams;
        const current = diagrams.find((d) => d.key === parsed.currentKey) ?? null;
        // Never auto-open the seeded sample (or first saved diagram): only a
        // diagram the user actually had open stays current. The sample stays
        // in the list untouched for them to pick explicitly.
        if (current && !isUntouchedSample(current)) {
          return { diagrams, currentKey: current.key };
        }
        const blank = diagrams.find(isUntouchedBlank) ?? blankDiagram();
        const next = diagrams.some((d) => d.key === blank.key) ? diagrams : [blank, ...diagrams];
        return { diagrams: next, currentKey: blank.key };
      }
    }
  } catch {
    // fall through to default
  }
  // No diagram opened yet: start on an empty untitled diagram, immediately
  // editable; edits autosave it as a new diagram (local + server).
  const item = blankDiagram();
  return { diagrams: [item], currentKey: item.key };
}

export function saveLocalDiagrams(diagrams: DiagramItem[], currentKey: string | null): void {
  try {
    writeScopedMirror(LOCAL_KEY, JSON.stringify({ diagrams, currentKey }));
  } catch {
    // storage blocked: server copy still persists when signed in
  }
}
