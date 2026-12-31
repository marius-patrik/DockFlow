import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { blankDiagram } from './blank-diagram';
import type { DiagramItem } from './diagram-item';
import { LOCAL_KEY } from './diagram-storage';
import { isUntouchedBlank } from './is-untouched-blank';
import { isUntouchedSample } from './is-untouched-sample';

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
