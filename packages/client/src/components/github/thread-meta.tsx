/**
 * Issue / PR thread management (parity slice 6): labels, assignees,
 * milestone, reactions, lock/pin/draft, timeline, comment edit/delete.
 * One panel serves both thread kinds; the server shares the issues
 * endpoints for both.
 */

export { CommentTools } from './thread-meta/comment-tools';
export { EditThread } from './thread-meta/edit-thread';
/** Split into declaration parts under ./thread-meta/ so no single file is a god-file. */
export { ThreadMeta } from './thread-meta/thread-meta';
