import type { ReviewThreadNode, ReviewThreadState } from '@dockflow/lib/github-review-threads';

/** Map REST review-comment id -> its thread's resolution state. */
export function reviewThreadStateByCommentId(
  threads: Array<ReviewThreadNode | null>,
): Map<number, ReviewThreadState> {
  const byComment = new Map<number, ReviewThreadState>();
  for (const thread of threads) {
    if (!thread) continue;
    for (const comment of thread.comments.nodes) {
      if (comment?.databaseId == null) continue;
      byComment.set(comment.databaseId, {
        threadId: thread.id,
        isResolved: thread.isResolved,
        isOutdated: thread.isOutdated,
      });
    }
  }
  return byComment;
}
