/**
 * Shared types for GitHub panel keyboard triage (UX checklist §20
 * GitHub): one keymap across the issue list, pull-request list and
 * notifications inbox, plus the inbox saved-filter shape. Movement
 * reuses panel-ux/next-triage-index, the issue/PR triage engine.
 */

export type TriageAction =
  'next' | 'previous' | 'first' | 'last' | 'open' | 'done' | 'read' | 'save' | 'create';

/** Actions every triage list supports; surfaces opt into the rest. */
export const TRIAGE_CORE_ACTIONS: TriageAction[] = ['next', 'previous', 'first', 'last', 'open'];

export interface InboxPrefs {
  filter: 'unread' | 'all' | 'participating' | 'saved';
  groupBy: 'repo' | 'date' | 'none';
}

export const INBOX_PREFS_KEY = 'dockflow:github-inbox-prefs';
