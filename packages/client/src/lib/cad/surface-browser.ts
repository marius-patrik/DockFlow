import { SURFACE_OPERATIONS } from './surface';

/** Surface-body browser inventory from design features (§5). */
export function surfaceBrowser(features: Array<Record<string, unknown>>) {
  const bodies = features
    .filter((f) => (SURFACE_OPERATIONS as readonly string[]).includes(f.kind as string))
    .map((f, index) => ({
      index,
      id: typeof f.id === 'string' ? f.id : `surface-${index + 1}`,
      name: typeof f.name === 'string' ? f.name : (f.kind as string),
      kind: f.kind as string,
      visible: f.visible !== false,
      appearance: typeof f.appearance === 'string' ? f.appearance : null,
    }));
  return { bodies, count: bodies.length, visibleCount: bodies.filter((b) => b.visible).length };
}
