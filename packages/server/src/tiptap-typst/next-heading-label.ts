import { headingSlug } from '@dockflow/plugin-document/functions/heading-slug';
import { seenState } from './active-heading-labels';

export function nextHeadingLabel(text: string): string {
  const base = headingSlug(text);
  const count = (seenState.current.get(base) ?? 0) + 1;
  seenState.current.set(base, count);
  return count === 1 ? base : `${base}-${count}`;
}
