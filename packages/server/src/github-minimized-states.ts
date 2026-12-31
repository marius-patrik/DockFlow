import { mapMinimizedState } from '@dockflow/client/lib/map-minimized-state';
import type { CommentMinimizedState } from '@dockflow/plugin-forge/functions/github-comment-minimize';

/**
 * Minimized-state fetch for REST comment lists (slice 47): REST issue /
 * review comments carry node_id but no minimized state, so one batched
 * GraphQL `nodes(ids:)` call per 100 ids supplies it via the
 * Minimizable interface. Best-effort — any failure returns what was
 * gathered so far (possibly empty) and detail queries still load.
 */
export type GraphqlRunner = <T>(query: string, variables: Record<string, unknown>) => Promise<T>;

type NodesResponse = {
  nodes: Array<
    | {
        id?: string;
        isMinimized?: boolean;
        minimizedReason?: string | null;
        viewerCanMinimize?: boolean;
      }
    | null
    | undefined
  >;
};

export async function fetchCommentMinimizedStates(
  graphql: GraphqlRunner,
  nodeIds: Array<string | null | undefined>,
): Promise<Map<string, CommentMinimizedState>> {
  const states = new Map<string, CommentMinimizedState>();
  const ids = [...new Set(nodeIds.filter((id): id is string => Boolean(id)))];
  for (let start = 0; start < ids.length; start += 100) {
    const batch = ids.slice(start, start + 100);
    try {
      const data = await graphql<NodesResponse>(
        `query ($ids: [ID!]!) {
          nodes(ids: $ids) {
            ... on Minimizable { isMinimized minimizedReason viewerCanMinimize }
            ... on Node { id }
          }
        }`,
        { ids: batch },
      );
      for (const node of data.nodes ?? []) {
        if (node?.id) states.set(node.id, mapMinimizedState(node));
      }
    } catch {
      break;
    }
  }
  return states;
}
