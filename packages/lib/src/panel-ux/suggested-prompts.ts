import type { ContextKind } from '@dockflow/client/lib/context-bus-core';

/**
 * Suggested prompts per context (UX checklist §20 Chat/agents, TODO row
 * 63): the empty conversation offers prompts that match the context
 * chips already attached, generic starters when nothing is attached.
 * Returns i18n keys under `panelUx.suggested.*`, deduped in chip order
 * and capped so the empty state stays scannable.
 */
export type SuggestedPromptKey =
  | 'explainContext'
  | 'findBugs'
  | 'writeTests'
  | 'reviewDiff'
  | 'summariseDiff'
  | 'explainError'
  | 'fixCommand'
  | 'explainQuery'
  | 'optimiseQuery'
  | 'summarisePage'
  | 'extractKeyPoints'
  | 'summariseIssue'
  | 'draftReply'
  | 'describeImage'
  | 'extractText'
  | 'rewriteText'
  | 'summariseText'
  | 'planTask'
  | 'explainTopic'
  | 'draftText'
  | 'brainstorm';

const BY_KIND: Record<ContextKind, SuggestedPromptKey[]> = {
  selection: ['explainContext', 'findBugs', 'writeTests'],
  file: ['explainContext', 'findBugs', 'writeTests'],
  diff: ['reviewDiff', 'summariseDiff', 'findBugs'],
  terminal: ['explainError', 'fixCommand'],
  'db-result': ['explainQuery', 'optimiseQuery'],
  'db-schema': ['explainQuery', 'optimiseQuery'],
  page: ['summarisePage', 'extractKeyPoints'],
  issue: ['summariseIssue', 'draftReply'],
  'pull-request': ['reviewDiff', 'summariseIssue', 'draftReply'],
  image: ['describeImage', 'extractText'],
  text: ['summariseText', 'rewriteText'],
};

const GENERIC: SuggestedPromptKey[] = ['planTask', 'explainTopic', 'draftText', 'brainstorm'];

export function suggestedPrompts(kinds: ContextKind[], cap = 4): SuggestedPromptKey[] {
  const seen = new Set<SuggestedPromptKey>();
  const prompts: SuggestedPromptKey[] = [];
  for (const kind of kinds) {
    for (const key of BY_KIND[kind] ?? []) {
      if (seen.has(key)) continue;
      seen.add(key);
      prompts.push(key);
      if (prompts.length >= cap) return prompts;
    }
  }
  return prompts.length > 0 ? prompts : GENERIC.slice(0, cap);
}
