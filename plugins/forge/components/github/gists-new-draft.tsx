import type { FileDraft } from './gists';

let draftKey = 0;

export function newDraft(filename = '', content = '', original: string | null = null): FileDraft {
  draftKey += 1;
  return { key: `draft-${draftKey}`, filename, content, original, removed: false };
}
