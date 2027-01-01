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

export type LaunchpadRecent =
  { kind: 'file'; path: string } | { kind: 'conversation'; conversation: LaunchpadConversation };

export interface Launchpad {
  /** Recent file paths, most-recent-first, deduped, capped. */
  files: string[];
  /** Conversations by last activity, newest first, capped. */
  conversations: LaunchpadConversation[];
  /** Pinned panel ids in pin order, valid ids only, deduped, capped. */
  pinned: string[];
  /** Single merged RECENT list (#1898): files+conversations interleaved
   * by rank (file timestamps are not recorded), capped total. */
  recent: LaunchpadRecent[];
  /** True when there is work to resume (files or conversations). */
  returning: boolean;
}

export const LAUNCHPAD_FILE_LIMIT = 6;
export const LAUNCHPAD_CONVERSATION_LIMIT = 6;
export const LAUNCHPAD_PINNED_LIMIT = 12;
export const LAUNCHPAD_RECENT_LIMIT = 6;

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
  const recent: LaunchpadRecent[] = [];
  for (let i = 0; recent.length < LAUNCHPAD_RECENT_LIMIT; i += 1) {
    const file = files[i];
    const conversation = conversations[i];
    if (file === undefined && conversation === undefined) break;
    if (file !== undefined && recent.length < LAUNCHPAD_RECENT_LIMIT)
      recent.push({ kind: 'file', path: file });
    if (conversation !== undefined && recent.length < LAUNCHPAD_RECENT_LIMIT)
      recent.push({ kind: 'conversation', conversation });
  }
  return {
    files,
    conversations,
    recent,
    pinned,
    returning: files.length > 0 || conversations.length > 0,
  };
}
