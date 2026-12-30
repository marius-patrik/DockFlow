export const DISCUSSION_REACTIONS = [
  'THUMBS_UP',
  'THUMBS_DOWN',
  'LAUGH',
  'HOORAY',
  'CONFUSED',
  'HEART',
  'ROCKET',
  'EYES',
] as const;

export type DiscussionReaction = (typeof DISCUSSION_REACTIONS)[number];

export const REACTION_EMOJI: Record<DiscussionReaction, string> = {
  THUMBS_UP: '👍',
  THUMBS_DOWN: '👎',
  LAUGH: '😄',
  HOORAY: '🎉',
  CONFUSED: '😕',
  HEART: '❤️',
  ROCKET: '🚀',
  EYES: '👀',
};

export type ReactionGroup = { content: string; count: number; viewerHasReacted: boolean };
export { normalizeReactionGroups } from '../../../packages/lib/src/github-discussion';
export { pollPercent } from '../../../packages/lib/src/github-discussion';
