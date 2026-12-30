import type { LinkedFlowResult } from './building-block-types';
import { textBoxCapacity } from './text-box-capacity';
import { textBoxChain } from './text-box-chain';
import type { DocumentTextObject } from './text-object-types';

/** Distribute the head box's text across its linked chain. */
export function flowLinkedText(objects: DocumentTextObject[], headId: string): LinkedFlowResult {
  const chain = textBoxChain(objects, headId);
  const segments: Record<string, string> = {};
  const capacities: Record<string, number> = {};
  if (!chain.length) return { segments, overflow: '', capacities };
  let remaining = chain[0]!.text;
  for (const box of chain) {
    const capacity = textBoxCapacity(box);
    capacities[box.id] = capacity;
    if (remaining.length <= capacity) {
      segments[box.id] = remaining;
      remaining = '';
    } else {
      // Break at the last word boundary inside capacity when possible.
      const slice = remaining.slice(0, capacity);
      const boundary = slice.lastIndexOf(' ');
      const cut = boundary > capacity * 0.5 ? boundary : capacity;
      segments[box.id] = remaining.slice(0, cut);
      remaining = remaining.slice(cut).replace(/^ /, '');
    }
  }
  return { segments, overflow: remaining, capacities };
}
