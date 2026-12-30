import type { BlenderSceneDocument } from '../scene-types';

export function uniqueObjectName(document: BlenderSceneDocument, base: string): string {
  if (!document.objects.some((object) => object.name === base)) return base;
  for (let i = 1; i < 10000; i++) {
    const candidate = `${base}.${String(i).padStart(3, '0')}`;
    if (!document.objects.some((object) => object.name === candidate)) return candidate;
  }
  return `${base}.${Date.now()}`;
}
