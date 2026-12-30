import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

function collectText(node: unknown, out: string[]): void {
  if (node === null || typeof node !== 'object') return;
  const record = node as Record<string, unknown>;
  if (typeof record.text === 'string') out.push(record.text);
  if (Array.isArray(record.content)) {
    for (const child of record.content) collectText(child, out);
  }
}

/**
 * Plaintext projection of a state payload: source text when the
 * document carries it, else the text nodes of the rich content,
 * else empty. Unparseable payloads project to empty rather than
 * failing the snapshot — state bytes stay authoritative.
 */
export function docPlaintextProjection(payload: string): string {
  let parsed: unknown;
  try {
    parsed = JSON.parse(payload);
  } catch (error) {
    ignoreCaughtError(
      'doc snapshot plaintext projection',
      error,
      'unparseable payloads project to empty; state bytes stay authoritative',
    );
    return '';
  }
  if (parsed === null || typeof parsed !== 'object') return '';
  const record = parsed as Record<string, unknown>;
  if (typeof record.sourceText === 'string' && record.sourceText.trim()) {
    return record.sourceText;
  }
  const parts: string[] = [];
  collectText(record.content, parts);
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}
