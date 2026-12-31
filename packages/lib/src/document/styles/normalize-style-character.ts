import {
  type CharacterFormat,
  EMPTY_CHARACTER_FORMAT,
} from '@dockflow/lib/document/character-format';
import { normalizeCharacterFormat } from '@dockflow/lib/document/normalize-character-format';
import type { StyleCharacter } from '@dockflow/lib/document/styles/document-styles';
import { pickKnown } from '@dockflow/lib/document/styles/pick-known';
import { recordOf } from '@dockflow/lib/document/styles/record-of';

export function normalizeStyleCharacter(raw: unknown): Partial<StyleCharacter> {
  const source = recordOf(raw);
  const character: Partial<StyleCharacter> = {};
  for (const key of ['bold', 'italic', 'underline', 'allCaps', 'smallCaps'] as const) {
    if (typeof source[key] === 'boolean') character[key] = source[key];
  }
  if (typeof source.color === 'string' && /^#[0-9a-f]{6}$/i.test(source.color)) {
    character.color = source.color.toLowerCase();
  }
  const format = pickKnown(recordOf(source.format), EMPTY_CHARACTER_FORMAT, (value) =>
    normalizeCharacterFormat(value as Partial<CharacterFormat>),
  );
  if (Object.keys(format).length) character.format = format;
  return character;
}
