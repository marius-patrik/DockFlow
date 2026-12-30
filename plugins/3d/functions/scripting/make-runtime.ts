import type { BlenderSceneDocument } from '../scene-types';
import { normalizeScripting } from './normalize-scripting';
import type { ScriptRuntime } from './script-runtime';

export function makeRuntime(document: BlenderSceneDocument): ScriptRuntime {
  const scripting = normalizeScripting(document);
  return {
    document,
    scripting,
    selected: new Set(document.objects[0] ? [document.objects[0].id] : []),
    activeId: document.objects[0]?.id ?? '',
    mode: 'OBJECT',
    currentTextId: '',
    depth: 0,
    closures: new Map(),
  };
}
