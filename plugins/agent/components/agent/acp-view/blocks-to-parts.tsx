import type { Block } from './part-01';

export function blocksToParts(blocks: Block[]): unknown[] {
  return blocks.flatMap((block): unknown[] => {
    switch (block.kind) {
      case 'text':
        return block.text.trim() ? [{ type: 'text', text: block.text }] : [];
      case 'thought':
        return block.text.trim() ? [{ type: 'reasoning', text: block.text }] : [];
      case 'tool':
        return [{ type: 'acp-tool', tool: block.tool }];
      case 'plan':
        return [{ type: 'acp-plan', entries: block.entries }];
      case 'file':
        return [block.part];
      case 'permission':
        return [{ type: 'acp-permission', decision: block.decision }];
      case 'unknown':
        return [{ type: 'acp-unknown', label: block.label, raw: block.raw }];
      default:
        return [];
    }
  });
}
