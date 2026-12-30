/**
 * Context bus contract (.agents/requirements/context-bus.md §1): the unit that
 * travels from any panel to an agent, canonical rendering, caps and
 * sensitive-source exclusion. Pure module — shared by client and server.
 */

export type ContextKind =
  | 'selection'
  | 'file'
  | 'diff'
  | 'terminal'
  | 'db-result'
  | 'db-schema'
  | 'page'
  | 'issue'
  | 'pull-request'
  | 'image'
  | 'text';

export interface ContextItem {
  id: string;
  kind: ContextKind;
  label: string;
  source: { panelId: string; targetType: string };
  ref?:
    | {
        path?: string | undefined;
        range?: { startLine: number; endLine: number } | undefined;
        url?: string | undefined;
        repo?: { owner: string; name: string } | undefined;
        number?: number | undefined;
        commit?: string | undefined;
      }
    | undefined;
  body: string;
  language?: string | undefined;
  truncated?: { originalBytes: number; keptBytes: number } | undefined;
  capturedAt: string;
}

export const CONTEXT_ITEM_CAP_BYTES = 64 * 1024;
export const CONTEXT_SEND_CAP_BYTES = 256 * 1024;

export const encoder = new TextEncoder();

export function contextBodyBytes(body: string): number {
  return encoder.encode(body).length;
}

/** Head+tail truncation with an explicit marker; sets `truncated`. */
export function capContextItem(item: ContextItem, capBytes = CONTEXT_ITEM_CAP_BYTES): ContextItem {
  const originalBytes = contextBodyBytes(item.body);
  if (originalBytes <= capBytes) return item;
  const marker = `\n… [truncated: ${originalBytes} bytes total] …\n`;
  const budget = Math.max(0, capBytes - contextBodyBytes(marker));
  const headChars = Math.floor((budget * 0.7) / 2);
  const tailChars = Math.floor((budget * 0.3) / 2);
  let body = item.body.slice(0, headChars) + marker + item.body.slice(-tailChars);
  while (contextBodyBytes(body) > capBytes && body.length > marker.length) {
    body = body.slice(0, Math.floor(body.length * 0.9));
  }
  return { ...item, body, truncated: { originalBytes, keptBytes: contextBodyBytes(body) } };
}

export function capContextItems(items: ContextItem[]): ContextItem[] {
  const capped = items.map((item) => capContextItem(item));
  let total = capped.reduce((sum, item) => sum + contextBodyBytes(item.body), 0);
  // Shrink from the largest item until the whole send fits.
  while (total > CONTEXT_SEND_CAP_BYTES && capped.length > 0) {
    const largest = capped.reduce((a, b) =>
      contextBodyBytes(a.body) >= contextBodyBytes(b.body) ? a : b,
    );
    const excess = total - CONTEXT_SEND_CAP_BYTES;
    const nextCap = Math.max(1024, contextBodyBytes(largest.body) - excess);
    const index = capped.indexOf(largest);
    capped[index] = capContextItem({ ...largest, truncated: undefined }, nextCap);
    const nextTotal = capped.reduce((sum, item) => sum + contextBodyBytes(item.body), 0);
    if (nextTotal >= total) break;
    total = nextTotal;
  }
  return capped;
}

/** Sensitive sources never become context items. */
export function isSensitiveContextItem(item: ContextItem): boolean {
  if (item.source.targetType === 'keychain-item') return true;
  const path = item.ref?.path ?? '';
  const base = path.split('/').pop() ?? '';
  if (base === '.env' || (base.startsWith('.env.') && base !== '.env.example')) return true;
  if (path === 'data' || path.startsWith('data/')) return true;
  return false;
}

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

export function makeContextItem(
  partial: Omit<ContextItem, 'id' | 'capturedAt'> & { id?: string | undefined },
): ContextItem {
  return {
    ...partial,
    id: partial.id ?? crypto.randomUUID(),
    capturedAt: new Date().toISOString(),
  };
}
