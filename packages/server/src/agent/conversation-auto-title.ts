import { firstTextPart } from './first-text-part';

export function conversationAutoTitle(parts: unknown): string {
  const text = firstTextPart(parts).replace(/\s+/g, ' ');
  return text.length > 80 ? `${text.slice(0, 79)}…` : text;
}
