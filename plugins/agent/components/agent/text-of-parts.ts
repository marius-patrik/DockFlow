import { partsArray } from './parts-array';

export function textOfParts(parts: unknown): string {
  return partsArray(parts)
    .filter((part) => part.type === 'text' && typeof part.text === 'string')
    .map((part) => part.text as string)
    .join('\n\n');
}
