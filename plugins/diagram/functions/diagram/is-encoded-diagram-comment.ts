import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { DIAGRAM_COMMENT_PREFIX } from './diagram-comment';

/** True for a well-formed encoded comment line. Malformed lookalikes
 * are preserved verbatim by comment writes, never silently dropped. */
export function isEncodedDiagramComment(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.startsWith(DIAGRAM_COMMENT_PREFIX.trim())) return false;
  try {
    const raw: unknown = JSON.parse(trimmed.slice(DIAGRAM_COMMENT_PREFIX.trim().length));
    if (typeof raw !== 'object' || raw === null) return false;
    const record = raw as Record<string, unknown>;
    return typeof record.id === 'string' && typeof record.text === 'string';
  } catch (error) {
    ignoreCaughtError(
      'parse encoded diagram comment',
      error,
      'a malformed lookalike line is simply not an encoded comment',
    );
    return false;
  }
}
