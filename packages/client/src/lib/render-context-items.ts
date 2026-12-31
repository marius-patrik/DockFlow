import type { ContextItem } from './context-bus-core';

function refSummary(item: ContextItem): string {
  const ref = item.ref;
  if (!ref) return '';
  const bits: string[] = [];
  if (ref.path) {
    bits.push(ref.range ? `${ref.path}:${ref.range.startLine}–${ref.range.endLine}` : ref.path);
  }
  if (ref.url) bits.push(ref.url);
  if (ref.repo)
    bits.push(`${ref.repo.owner}/${ref.repo.name}${ref.number ? `#${ref.number}` : ''}`);
  if (ref.commit) bits.push(ref.commit.slice(0, 12));
  return bits.length > 0 ? ` (${bits.join(' · ')})` : '';
}

/** One canonical markdown block per item — every consumer sees this. */
export function renderContextItems(items: ContextItem[]): string {
  return items
    .map((item) => {
      const header = `### Context: ${item.label}${refSummary(item)} [${item.kind}]`;
      if (!item.body) return header;
      const fence = item.body.includes('```') ? '````' : '```';
      return `${header}\n\n${fence}${item.language ?? ''}\n${item.body}\n${fence}`;
    })
    .join('\n\n');
}
