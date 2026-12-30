import type { CadElectronicsLink } from '../cad-types';

export function electronicsHash(link: CadElectronicsLink): string {
  const text = JSON.stringify([
    link.outline.map(([x, y]) => [Math.round(x * 1000), Math.round(y * 1000)]),
    link.components.map((c) => [c.reference, Math.round(c.x * 1000), Math.round(c.y * 1000)]),
    link.thicknessMm,
  ]);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}
