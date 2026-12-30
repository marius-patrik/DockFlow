/**
 * Empty-workspace launchpad sections (UX phase 12,
 * .agents/requirements/ux-phase12.md). Pure: the component feeds the store's
 * recent files, the conversation list and the pinned panel ids in;
 * dedupe, ordering, caps and validity filtering happen here so they
 * are unit-tested without rendering.
 */

export interface LaunchpadConversation {
  id: number;
  title: string;
  kind: string;
  updatedAt: string;
}

export interface LaunchpadInput {
  recentFiles: readonly string[];
  conversations: readonly LaunchpadConversation[];
  pinnedPanels: readonly string[];
  validPanelIds: readonly string[];
}

export interface Launchpad {
  /** Recent file paths, most-recent-first, deduped, capped. */
  files: string[];
  /** Conversations by last activity, newest first, capped. */
  conversations: LaunchpadConversation[];
  /** Pinned panel ids in pin order, valid ids only, deduped, capped. */
  pinned: string[];
  /** True when there is work to resume (files or conversations). */
  returning: boolean;
}

export const LAUNCHPAD_FILE_LIMIT = 6;
export const LAUNCHPAD_CONVERSATION_LIMIT = 6;
export const LAUNCHPAD_PINNED_LIMIT = 12;

function dedupeCap(values: readonly string[], limit: number): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const trimmed = value.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
    if (result.length >= limit) break;
  }
  return result;
}

function activityTime(conversation: LaunchpadConversation): number {
  const time = Date.parse(conversation.updatedAt);
  return Number.isNaN(time) ? Number.NEGATIVE_INFINITY : time;
}

export function buildLaunchpad(input: LaunchpadInput): Launchpad {
  const files = dedupeCap(input.recentFiles, LAUNCHPAD_FILE_LIMIT);
  const conversations = [...input.conversations]
    .sort((a, b) => activityTime(b) - activityTime(a) || b.id - a.id)
    .slice(0, LAUNCHPAD_CONVERSATION_LIMIT);
  const valid = new Set(input.validPanelIds);
  const pinned = dedupeCap(
    input.pinnedPanels.filter((id) => valid.has(id)),
    LAUNCHPAD_PINNED_LIMIT,
  );
  return {
    files,
    conversations,
    pinned,
    returning: files.length > 0 || conversations.length > 0,
  };
}
