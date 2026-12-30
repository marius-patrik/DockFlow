import { num } from './num';
import { parseSpiceValue } from './parse-spice-value';

export function sourceLine(
  reference: string,
  nodes: string[],
  value: string,
  needsAc: boolean,
): string {
  const trimmed = value.trim();
  if (/\b(sin|pulse|pwl|exp|sffm|am|dc|ac)\b/i.test(trimmed)) {
    const safe = trimmed.replace(/[^A-Za-z0-9_.\s()+-]/g, '');
    return `${reference} ${nodes.join(' ')} ${safe}`;
  }
  const dc = parseSpiceValue(trimmed) ?? 0;
  return `${reference} ${nodes.join(' ')} DC ${num(dc)}${needsAc ? ' AC 1' : ''}`;
}
