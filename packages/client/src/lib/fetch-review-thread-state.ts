import type {
  GraphqlFn,
  ReviewThreadNode,
  ReviewThreadState,
} from '@dockflow/plugin-forge/functions/github-review-threads';
import { reviewThreadStateByCommentId } from './review-thread-state-by-comment-id';

/**
 * Thread state per REST comment id via GraphQL reviewThreads
 * (paginated, capped). Empty map when GraphQL is unavailable —
 * resolution state is enrichment, never a hard failure.
 */
export async function fetchReviewThreadState(
  graphql: GraphqlFn,
  owner: string,
  repo: string,
  number: number,
): Promise<Map<number, ReviewThreadState>> {
  type Response = {
    repository: {
      pullRequest: {
        reviewThreads: {
          pageInfo: { hasNextPage: boolean; endCursor: string | null };
          nodes: Array<ReviewThreadNode | null>;
        };
      } | null;
    } | null;
  };
  const threads: Array<ReviewThreadNode | null> = [];
  let cursor: string | null = null;
  try {
    for (let page = 0; page < 10; page += 1) {
      const data: Response = await graphql<Response>(
        `query ($owner: String!, $repo: String!, $number: Int!, $cursor: String) {
          repository(owner: $owner, name: $repo) {
            pullRequest(number: $number) {
              reviewThreads(first: 100, after: $cursor) {
                pageInfo { hasNextPage endCursor }
                nodes {
                  id isResolved isOutdated
                  comments(first: 100) { nodes { databaseId } }
                }
              }
            }
          }
        }`,
        { owner, repo, number, cursor },
      );
      const connection = data.repository?.pullRequest?.reviewThreads;
      if (!connection) break;
      threads.push(...connection.nodes);
      if (!connection.pageInfo.hasNextPage) break;
      cursor = connection.pageInfo.endCursor;
    }
  } catch {
    return new Map();
  }
  return reviewThreadStateByCommentId(threads);
}
