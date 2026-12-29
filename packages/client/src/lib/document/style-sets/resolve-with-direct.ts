import type { CharacterFormat } from '../character-format';
import type { ParagraphFormat } from '../paragraph-format';
import {
  type DocumentStyle,
  resolveDocumentStyle,
  type StyleCharacter,
  type StyleTextAlign,
} from '../styles';

export interface DirectFormatting {
  paragraph?: Partial<ParagraphFormat> | undefined;
  character?: Partial<StyleCharacter> | undefined;
  textAlign?: StyleTextAlign | null | undefined;
}

export interface EffectiveFormatting {
  textAlign: StyleTextAlign | null;
  paragraph: ParagraphFormat;
  character: StyleCharacter & { format: CharacterFormat };
}

/**
 * Word cascade, per property: docDefaults (Normal, via the based-on
 * chain) < paragraph style < character style < direct formatting.
 * Null/undefined direct values inherit; explicit values win.
 */
export function resolveWithDirect(
  catalogue: DocumentStyle[],
  paragraphStyleId: string,
  characterStyleId: string | null,
  direct: DirectFormatting,
): EffectiveFormatting {
  const paragraphStyle =
    resolveDocumentStyle(paragraphStyleId, catalogue) ?? resolveDocumentStyle('normal', catalogue);
  const characterStyle = characterStyleId
    ? resolveDocumentStyle(characterStyleId, catalogue)
    : null;
  const paragraph = { ...(paragraphStyle?.paragraph as ParagraphFormat) };
  for (const [key, value] of Object.entries(direct.paragraph ?? {})) {
    if (value !== null && value !== undefined) {
      (paragraph as unknown as Record<string, unknown>)[key] = value;
    }
  }
  const character: StyleCharacter & { format: CharacterFormat } = {
    ...(paragraphStyle?.character as StyleCharacter & { format: CharacterFormat }),
    format: { ...(paragraphStyle?.character.format as CharacterFormat) },
  };
  const layerCharacter = (layer: Partial<StyleCharacter> | undefined) => {
    if (!layer) return;
    for (const key of ['bold', 'italic', 'underline', 'allCaps', 'smallCaps', 'color'] as const) {
      if (layer[key] !== null && layer[key] !== undefined)
        (character as unknown as Record<string, unknown>)[key] = layer[key];
    }
    if (layer.color !== null && layer.color !== undefined) character.color = layer.color;
    for (const [key, value] of Object.entries(layer.format ?? {})) {
      if (value !== null && value !== undefined) {
        (character.format as unknown as Record<string, unknown>)[key] = value;
      }
    }
  };
  layerCharacter(characterStyle?.character);
  layerCharacter(direct.character);
  return {
    textAlign: direct.textAlign ?? paragraphStyle?.textAlign ?? null,
    paragraph,
    character,
  };
}
