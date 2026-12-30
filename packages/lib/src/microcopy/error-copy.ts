/**
 * Error copy template (UX checklist §4, TODO row 39): every error
 * surface answers what happened, why, what to do next, and what was
 * preserved — in that order, sentence case, no blame. Callers pass
 * already-translated fragments; this composes them into the toast
 * title (what happened) and description (why, action, preserved),
 * normalising each fragment to exactly one sentence.
 */
export interface ErrorCopyParts {
  /** What happened, past tense, naming the object. */
  what: string;
  /** Why it happened, plain language. */
  why?: string | undefined;
  /** What the user can do next, verb first. */
  action?: string | undefined;
  /** What was preserved, e.g. "Your draft is saved". */
  preserved?: string | undefined;
}

function sentence(fragment: string): string {
  const trimmed = fragment.trim().replace(/[.\s]+$/, '');
  return trimmed ? `${trimmed}.` : '';
}

export function errorCopy(parts: ErrorCopyParts): { title: string; description: string } {
  const description = [parts.why, parts.action, parts.preserved]
    .filter((fragment): fragment is string => Boolean(fragment?.trim()))
    .map(sentence)
    .filter(Boolean)
    .join(' ');
  return { title: sentence(parts.what).replace(/\.$/, ''), description };
}
