import type { SchematicClipboard } from './schematic-clipboard';

export function clipboardToText(payload: SchematicClipboard): string {
  return JSON.stringify(payload);
}
