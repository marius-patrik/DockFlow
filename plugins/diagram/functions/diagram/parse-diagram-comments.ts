import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { DIAGRAM_COMMENT_PREFIX, type DiagramComment } from './diagram-comment';
import type { VisualModel } from './types';

/** Read the comments a model carries in its preserved extra lines.
 * Malformed comment lines are skipped here and stay preserved verbatim
 * in the code, so nothing is silently destroyed. */
export function parseDiagramComments(model: VisualModel): DiagramComment[] {
  const comments: DiagramComment[] = [];
  for (const line of model.extraLines) {
    const trimmed = line.trim();
    if (!trimmed.startsWith(DIAGRAM_COMMENT_PREFIX.trim())) continue;
    try {
      const raw: unknown = JSON.parse(trimmed.slice(DIAGRAM_COMMENT_PREFIX.trim().length));
      if (typeof raw !== 'object' || raw === null) continue;
      const record = raw as Record<string, unknown>;
      if (typeof record.id !== 'string' || typeof record.text !== 'string') continue;
      comments.push({
        id: record.id,
        nodeId: typeof record.nodeId === 'string' ? record.nodeId : null,
        author: typeof record.author === 'string' ? record.author : '',
        text: record.text,
        createdAt: typeof record.createdAt === 'string' ? record.createdAt : '',
        resolved: record.resolved === true,
      });
    } catch (error) {
      ignoreCaughtError(
        'parse diagram comment',
        error,
        'a malformed comment line is skipped here and stays preserved verbatim in the code',
      );
    }
  }
  return comments;
}
