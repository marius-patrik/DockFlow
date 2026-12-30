import type { BlenderSceneDocument } from '@dockflow/client/lib/blender/scene-types';

export function uniqueName(document: BlenderSceneDocument, base: string): string {
  const names = new Set(document.objects.map((o) => o.name));
  if (!names.has(base)) return base;
  for (let i = 1; ; i++) {
    const candidate = `${base}.${String(i).padStart(3, '0')}`;
    if (!names.has(candidate)) return candidate;
  }
}
