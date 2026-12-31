import { contextBodyBytes } from './context-body-bytes';
import { CONTEXT_ITEM_CAP_BYTES, type ContextItem } from './context-bus-core';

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
