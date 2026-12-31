import type { CharacterFormat } from '@dockflow/lib/document/character-format';

export function isEmptyCharacterFormat(format: CharacterFormat): boolean {
  return Object.values(format).every((value) => value === null);
}
