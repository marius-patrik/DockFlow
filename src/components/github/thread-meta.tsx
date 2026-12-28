/**
 * Issue / PR thread management (parity slice 6): labels, assignees,
 * milestone, reactions, lock/pin/draft, timeline, comment edit/delete.
 * One panel serves both thread kinds; the server shares the issues
 * endpoints for both.
 */

/** Split into declaration parts under ./thread-meta/ so no single file is a god-file. */
export { ThreadMeta, ReactionsBar } from './thread-meta/part-01';
export { CommentTools, EditThread } from './thread-meta/part-02';
