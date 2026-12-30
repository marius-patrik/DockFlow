import type { BlenderImage } from './scene-types';

export function uniqueImageName(images: BlenderImage[], base: string): string {
  const names = new Set(images.map((i) => i.name));
  if (!names.has(base)) return base;
  for (let i = 1; ; i++) {
    const candidate = `${base}.${String(i).padStart(3, '0')}`;
    if (!names.has(candidate)) return candidate;
  }
}
