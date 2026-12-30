import { asRecord } from './as-record';
import { contentText } from './content-text';
import type { Block } from './part-01';

export function appendChunk(
  blocks: Block[],
  kind: 'text' | 'thought',
  update: Record<string, unknown>,
): Block[] {
  const content = asRecord(update.content);
  if (content.type === 'image' && typeof content.data === 'string') {
    return [
      ...blocks,
      {
        kind: 'file',
        part: {
          type: 'file',
          mediaType: typeof content.mimeType === 'string' ? content.mimeType : 'image/png',
          filename: 'agent-image',
          url: `data:${typeof content.mimeType === 'string' ? content.mimeType : 'image/png'};base64,${content.data}`,
        },
      },
    ];
  }
  const text = contentText(update.content);
  if (text === null) {
    return [...blocks, { kind: 'unknown', label: 'Agent content', raw: update.content }];
  }
  const last = blocks[blocks.length - 1];
  if (last && last.kind === kind) {
    return [...blocks.slice(0, -1), { kind, text: last.text + text }];
  }
  return [...blocks, { kind, text }];
}
