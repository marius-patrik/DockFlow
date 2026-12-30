import { readFileSync } from 'node:fs';
import type { LoadedFont } from './illustrator-text';
import { fontPath } from './illustrator-text-font-path';
import { loadHb } from './illustrator-text-load-hb';

export async function loadFont(
  family: string,
  variations: Record<string, number>,
  bold = false,
  italic = false,
): Promise<LoadedFont> {
  const hb = await loadHb();
  const data = readFileSync(fontPath(family, bold, italic));
  const blob = new hb.Blob(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
  const face = new hb.Face(blob, 0);
  const font = new hb.Font(face);
  const axes = Object.entries(variations);
  if (axes.length) font.setVariations(axes.map(([tag, value]) => new hb.Variation(tag, value)));
  return { hb, face, font, upem: face.upem || 1000 };
}
