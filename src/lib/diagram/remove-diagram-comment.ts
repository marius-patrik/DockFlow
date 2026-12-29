import { DIAGRAM_COMMENT_PREFIX } from './diagram-comment';
import { isEncodedDiagramComment } from './is-encoded-diagram-comment';
import { parseDiagramComments } from './parse-diagram-comments';
import type { VisualModel } from './types';

/** Remove one comment by id, returning a new model. */
export function removeDiagramComment(model: VisualModel, commentId: string): VisualModel {
  const next = parseDiagramComments(model).filter((comment) => comment.id !== commentId);
  const kept = model.extraLines.filter((line) => !isEncodedDiagramComment(line));
  return {
    ...model,
    extraLines: [
      ...kept,
      ...next.map((entry) => `${DIAGRAM_COMMENT_PREFIX}${JSON.stringify(entry)}`),
    ],
  };
}
