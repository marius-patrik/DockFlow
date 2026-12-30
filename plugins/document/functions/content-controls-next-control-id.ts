import type { ContentControlKind } from './content-controls';

let idCounter = 0;

export function nextControlId(kind: ContentControlKind): string {
  idCounter += 1;
  return `cc-${kind}-${Date.now().toString(36)}-${idCounter.toString(36)}`;
}
