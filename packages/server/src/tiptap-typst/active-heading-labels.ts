import { headingSlug } from '@dockflow/client/lib/document/heading-slug';

/**
 * Heading label slugs for the current synchronous serialize pass:
 * every heading emits a `<slug>` Typst label so place hyperlinks and
 * cross-references (`#link(<slug>)`) resolve in PDF. Slugs dedupe in
 * document order, matching `collectHeadings` in the links engine.
 * Same module-slot pattern as active-catalogue (synchronous pass).
 */
let seen = new Map<string, number>();

export function resetHeadingLabels(): void {
  seen = new Map();
}

export function nextHeadingLabel(text: string): string {
  const base = headingSlug(text);
  const count = (seen.get(base) ?? 0) + 1;
  seen.set(base, count);
  return count === 1 ? base : `${base}-${count}`;
}
