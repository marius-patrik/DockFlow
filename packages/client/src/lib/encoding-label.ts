import { EDITOR_ENCODINGS } from './editor-status';

export function encodingLabel(id: string): string {
  return EDITOR_ENCODINGS.find((entry) => entry.id === id)?.label ?? id;
}
