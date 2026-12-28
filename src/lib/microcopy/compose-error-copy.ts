/**
 * Error copy template (UX §4): what happened, why, what to do, and
 * what was preserved — in that order, each part optional except the
 * headline. Shared error surfaces render the composed lines so every
 * panel answers the same four questions the same way.
 */
export interface ErrorCopyParts {
  what: string;
  why?: string | undefined;
  action?: string | undefined;
  preserved?: string | undefined;
}

export function composeErrorCopy(parts: ErrorCopyParts): string[] {
  return [parts.what, parts.why, parts.action, parts.preserved]
    .map((line) => line?.trim())
    .filter((line): line is string => Boolean(line));
}
