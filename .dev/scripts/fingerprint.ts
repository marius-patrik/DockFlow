import { createHash } from 'node:crypto';

/** Normalise volatile bits so the same failure dedupes across runs. */
export function fingerprint(log: string): string {
  const normalised = log
    .replace(/\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:?\d{2})?/g, '<ts>')
    .replace(/\b[0-9a-f]{8}-[0-9a-f-]{27,}\b/gi, '<uuid>')
    .replace(/0x[0-9a-f]+/gi, '<addr>')
    .replace(/:\d{2,5}\b/g, ':<port>')
    .replace(/\b\d+(\.\d+)?(ms|s)\b/g, '<dur>')
    .replace(/\/tmp\/[^\s'"]+/g, '<tmp>')
    .split('\n')
    .filter((l) => /error|fail|exception|assert|timeout|refused|oom|killed/i.test(l))
    .slice(0, 40)
    .join('\n');
  return createHash('sha256').update(normalised).digest('hex').slice(0, 16);
}
