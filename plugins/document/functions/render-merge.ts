import { addressBlock } from './address-block';
import { greetingLine } from './greeting-line';
import { fold } from './mailings-fold';
import { matchFields } from './match-fields';

/**
 * Render one merged document. Supports «Field» / {{Field}},
 * «AddressBlock», «GreetingLine», {{#if Field=value}}…{{else}}…{{/if}},
 * {{MergeRecord}} and {{SkipIf Field=value}} (returns null).
 */
export function renderMerge(
  template: string,
  record: Record<string, string>,
  options: { mapping?: Record<string, string | null>; recordNumber?: number } = {},
): string | null {
  const mapping = options.mapping ?? matchFields(Object.keys(record));
  const skip = template.match(/\{\{SkipIf\s+([^}=]+)=([^}]*)\}\}/);
  if (skip && fold(record[(skip[1] as string).trim()] ?? '') === fold((skip[2] as string).trim()))
    return null;
  let out = template.replace(/\{\{SkipIf[^}]*\}\}/g, '');
  out = out.replace(
    /\{\{#if\s+([^}=]+)=([^}]*)\}\}([\s\S]*?)(?:\{\{else\}\}([\s\S]*?))?\{\{\/if\}\}/g,
    (_m, field: string, value: string, yes: string, no = '') =>
      fold(record[field.trim()] ?? '') === fold(value.trim()) ? yes : no,
  );
  out = out
    .replace(/«AddressBlock»|\{\{AddressBlock\}\}/g, addressBlock(record, mapping))
    .replace(/«GreetingLine»|\{\{GreetingLine\}\}/g, greetingLine(record, mapping))
    .replace(/\{\{MergeRecord\}\}/g, String(options.recordNumber ?? 1));
  out = out.replace(/«([^»]+)»|\{\{([^}]+)\}\}/g, (_m, a?: string, b?: string) => {
    const field = (a ?? b ?? '').trim();
    const exact = record[field];
    if (exact !== undefined) return exact;
    const found = Object.keys(record).find((key) => fold(key) === fold(field));
    return found ? (record[found] as string) : '';
  });
  return out;
}
