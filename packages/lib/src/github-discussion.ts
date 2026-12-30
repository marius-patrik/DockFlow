/** Pure discussion helpers (slice 42): reactions, poll maths, label diff. */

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

/** All eight reactions in canonical order, junk groups dropped, counts clamped. */
export function normalizeReactionGroups(groups: ReactionGroup[] | null | undefined) {
  return DISCUSSION_REACTIONS.map((content) => {
    const group = (groups ?? []).find((entry) => entry?.content === content);
    return {
      content,
      emoji: REACTION_EMOJI[content],
      count: Math.max(0, Math.trunc(group?.count ?? 0) || 0),
      viewerHasReacted: group?.viewerHasReacted === true,
    };
  });
}

export function pollPercent(votes: number, total: number): number {
  if (!Number.isFinite(votes) || !Number.isFinite(total) || total <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((votes / total) * 100)));
}

/** Label ids to add/remove to reach `desired` from `current` (deduped). */
export function labelDiff(current: string[], desired: string[]) {
  const currentSet = new Set(current);
  const desiredSet = new Set(desired);
  return {
    add: [...desiredSet].filter((id) => !currentSet.has(id)),
    remove: [...currentSet].filter((id) => !desiredSet.has(id)),
  };
}
