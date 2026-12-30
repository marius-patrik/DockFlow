import type { CharacterFormat } from './character-format';

export function isEmptyCharacterFormat(format: CharacterFormat): boolean {
  return Object.values(format).every((value) => value === null);
}
