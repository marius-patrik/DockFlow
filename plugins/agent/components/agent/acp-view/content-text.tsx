import { asRecord } from './as-record';

export function contentText(content: unknown): string | null {
  const record = asRecord(content);
  if (record.type === 'text' && typeof record.text === 'string') return record.text;
  if (record.type === 'resource_link' && typeof record.uri === 'string') {
    const name = typeof record.name === 'string' ? record.name : record.uri;
    return `[${name}](${record.uri})`;
  }
  const resource = asRecord(record.resource);
  if (record.type === 'resource' && typeof resource.text === 'string') return resource.text;
  return null;
}
