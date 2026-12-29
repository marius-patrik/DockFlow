/** A comment on a diagram, optionally anchored to one node. Comments
 * persist inside the Mermaid code as `%% dockflow:comment {…}` lines,
 * so they travel with the existing local + account diagram storage and
 * stay valid Mermaid everywhere. */
export interface DiagramComment {
  id: string;
  /** Node the comment is about; null is the whole diagram. */
  nodeId: string | null;
  author: string;
  text: string;
  createdAt: string;
  resolved: boolean;
}

export const DIAGRAM_COMMENT_PREFIX = '%% dockflow:comment ';
