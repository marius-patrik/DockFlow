import type { DocNode } from './accessibility-model';

export function headingLevel(block: DocNode): number {
  if (block.type === 'heading') {
    return Math.min(9, Math.max(1, Number(block.attrs?.level) || 1));
  }
  const outline = block.attrs?.outlineLevel;
  return typeof outline === 'number' && outline > 0 ? Math.min(9, outline) : 0;
}
