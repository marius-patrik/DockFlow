import type { BlenderObjectKind } from '../scene-types';

/** Properties tabs visible for an object kind (context-sensitive). */
export function propertiesTabsFor(kind: BlenderObjectKind | undefined): string[] {
  const base = ['tool', 'render', 'output', 'viewLayer', 'scene', 'world', 'object'];
  if (!kind) return base;
  if (kind === 'camera' || kind === 'light' || kind === 'speaker' || kind === 'empty') {
    return [...base, 'constraints', 'data'];
  }
  return [
    ...base,
    'modifiers',
    'particles',
    'physics',
    'constraints',
    'data',
    'material',
    'texture',
  ];
}
