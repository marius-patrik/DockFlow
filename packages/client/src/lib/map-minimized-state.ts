import { type CommentMinimizedState, NOT_MINIMIZED } from '@dockflow/lib/github-comment-minimize';
import { normalizeMinimizedReason } from './normalize-minimized-reason';

/** Map a Minimizable GraphQL node (or junk) to the shared state shape. */
export function mapMinimizedState(node: unknown): CommentMinimizedState {
  if (!node || typeof node !== 'object') return { ...NOT_MINIMIZED };
  const record = node as Record<string, unknown>;
  const isMinimized = record.isMinimized === true;
  return {
    isMinimized,
    minimizedReason: isMinimized ? normalizeMinimizedReason(record.minimizedReason) : null,
    viewerCanMinimize: record.viewerCanMinimize === true,
  };
}
