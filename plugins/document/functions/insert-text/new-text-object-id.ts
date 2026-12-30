import type { TextObjectKind } from './text-object-types';

let objectCounter = 0;

export function newTextObjectId(kind: TextObjectKind = 'textbox'): string {
  objectCounter += 1;
  return `${kind}-${Date.now().toString(36)}-${objectCounter}`;
}
