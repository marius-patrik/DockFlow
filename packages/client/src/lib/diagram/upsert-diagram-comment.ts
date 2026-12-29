import { DIAGRAM_COMMENT_PREFIX, type DiagramComment } from './diagram-comment';
import { isEncodedDiagramComment } from './is-encoded-diagram-comment';
import { parseDiagramComments } from './parse-diagram-comments';
import type { VisualModel } from './types';

/** Add a comment, or replace the one with the same id (resolve/reopen),
 * returning a new model whose extra lines carry the encoded comment. */
export function upsertDiagramComment(model: VisualModel, comment: DiagramComment): VisualModel {
  const existing = parseDiagramComments(model);
  const next = existing.some((candidate) => candidate.id === comment.id)
    ? existing.map((candidate) => (candidate.id === comment.id ? comment : candidate))
    : [...existing, comment];
  const kept = model.extraLines.filter((line) => !isEncodedDiagramComment(line));
  return {
    ...model,
    extraLines: [
      ...kept,
      ...next.map((entry) => `${DIAGRAM_COMMENT_PREFIX}${JSON.stringify(entry)}`),
    ],
  };
}
