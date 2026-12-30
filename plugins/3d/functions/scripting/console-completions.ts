import type { BlenderSceneDocument } from '../scene-types';
import { normalizeScripting } from './normalize-scripting';
import { API_DOCS } from './scripting-catalogue';

export function consoleCompletions(document: BlenderSceneDocument, prefix: string): string[] {
  const scripting = normalizeScripting(document);
  const candidates = [
    ...API_DOCS.map((entry) => entry.path),
    ...Object.keys(scripting.consoleVars),
    'bpy',
    'print',
    'len',
    'range',
    'list',
    'dict',
    'sorted',
    'enumerate',
  ];
  const needle = prefix.trim();
  return [...new Set(candidates.filter((candidate) => candidate.startsWith(needle)))].slice(0, 24);
}
