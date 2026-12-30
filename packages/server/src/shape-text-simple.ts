import type { CharacterAttrs, Subpath } from '@dockflow/plugin-vector/functions/illustrator/model';
import { shapeRun } from './shape-run';

const translateEm = (sp: Subpath, dx: number, dy: number): Subpath => ({
  closed: sp.closed,
  anchors: sp.anchors.map((a) => ({
    point: { x: a.point.x + dx, y: a.point.y + dy },
    inHandle: a.inHandle ? { x: a.inHandle.x + dx, y: a.inHandle.y + dy } : undefined,
    outHandle: a.outHandle ? { x: a.outHandle.x + dx, y: a.outHandle.y + dy } : undefined,
    smooth: a.smooth,
  })),
});

/** Back-compat single-line shaping (slice 1 shapeText procedure). */
export async function shapeTextSimple(
  text: string,
  character: CharacterAttrs,
): Promise<{ subpaths: Subpath[]; advance: number }> {
  const { glyphs, advance } = await shapeRun(text, character);
  const subpaths: Subpath[] = [];
  let x = 0;
  for (const glyph of glyphs) {
    for (const sp of glyph.subpaths) subpaths.push(translateEm(sp, x, 0));
    x += glyph.advance;
  }
  return { subpaths, advance };
}
