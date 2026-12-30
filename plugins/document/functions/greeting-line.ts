import { get } from './mailings-get';

export function greetingLine(
  record: Record<string, string>,
  mapping: Record<string, string | null>,
  options: { style?: 'dear' | 'hello' | 'none'; fallback?: string } = {},
): string {
  const name =
    [get(record, mapping, 'Title'), get(record, mapping, 'LastName')].filter(Boolean).join(' ') ||
    get(record, mapping, 'FirstName');
  if (!name) return options.fallback ?? 'Dear Sir or Madam,';
  if (options.style === 'hello') return `Hello ${name},`;
  if (options.style === 'none') return `${name},`;
  return `Dear ${name},`;
}
