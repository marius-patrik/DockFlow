/**
 * Success toast copy (UX checklist §4, TODO row 39): past tense and
 * specific — what was done to which object ("Copied password"), then
 * the consequence or next step where useful ("Clipboard clears in
 * 30 s"). Callers pass already-translated fragments; this composes
 * them into the toast title (done) and description (detail, next),
 * normalising each fragment to exactly one sentence. The optional
 * action is the useful follow-up (Undo, Reveal, Open), rendered by
 * `toast.successCopy` as the toast action button.
 */
export interface SuccessCopyParts {
  /** What was done, past tense, naming the object. */
  done: string;
  /** Consequence or scope, e.g. "Clipboard clears in 30 s". */
  detail?: string | undefined;
  /** What the user can do next, verb first. */
  next?: string | undefined;
}

function sentence(fragment: string): string {
  const trimmed = fragment.trim().replace(/[.\s]+$/, '');
  return trimmed ? `${trimmed}.` : '';
}

export function successCopy(parts: SuccessCopyParts): { title: string; description: string } {
  const description = [parts.detail, parts.next]
    .filter((fragment): fragment is string => Boolean(fragment?.trim()))
    .map(sentence)
    .filter(Boolean)
    .join(' ');
  return { title: sentence(parts.done).replace(/\.$/, ''), description };
}
