import type {
  CharacterAttrs,
  ParagraphAttrs,
  Subpath,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { parsePathData } from '@dockflow/plugin-vector/functions/illustrator/svg';
import type { ShapedGlyph } from '@dockflow/plugin-vector/functions/illustrator/text';
import { loadFont } from './illustrator-text-load-font';

/** Shape one run; glyphs in em units (y-up), tracking applied to advances. */
export async function shapeRun(
  text: string,
  character: CharacterAttrs,
  paragraph?: ParagraphAttrs,
  style?: { bold?: boolean; italic?: boolean },
): Promise<{ glyphs: ShapedGlyph[]; advance: number }> {
  const { hb, font, upem } = await loadFont(
    character.fontFamily,
    character.variations,
    style?.bold,
    style?.italic,
  );
  const shaped =
    character.caps === 'all' || character.caps === 'small' ? text.toLocaleUpperCase() : text;
  const buffer = new hb.Buffer();
  buffer.addText(shaped);
  buffer.guessSegmentProperties();
  if (paragraph?.language) buffer.setLanguage(paragraph.language);
  const features = Object.entries(character.features).map(
    ([tag, value]) => new hb.Feature(tag, value ? 1 : 0),
  );
  if (character.kerning === 'manual') features.push(new hb.Feature('kern', 0));
  hb.shape(font, buffer, features);
  const infos = buffer.getGlyphInfos();
  const positions = buffer.getGlyphPositions();
  const glyphs: ShapedGlyph[] = [];
  let cursor = 0;
  infos.forEach((info, i) => {
    const pos = positions[i]!;
    const pathData = font.glyphToPath(info.codepoint);
    const subpaths: Subpath[] = pathData
      ? parsePathData(pathData).map((sp) => ({
          closed: sp.closed,
          anchors: sp.anchors.map((a) => ({
            point: { x: (pos.xOffset + a.point.x) / upem, y: (pos.yOffset + a.point.y) / upem },
            inHandle: a.inHandle
              ? { x: (pos.xOffset + a.inHandle.x) / upem, y: (pos.yOffset + a.inHandle.y) / upem }
              : undefined,
            outHandle: a.outHandle
              ? { x: (pos.xOffset + a.outHandle.x) / upem, y: (pos.yOffset + a.outHandle.y) / upem }
              : undefined,
          })),
        }))
      : [];
    const advance = pos.xAdvance / upem + character.tracking / 1000;
    glyphs.push({ subpaths, advance, cluster: info.cluster });
    cursor += advance;
  });
  return { glyphs, advance: cursor };
}
