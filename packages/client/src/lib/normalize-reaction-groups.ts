import {
  DISCUSSION_REACTIONS,
  REACTION_EMOJI,
  type ReactionGroup,
} from '@dockflow/lib/github-discussion';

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
