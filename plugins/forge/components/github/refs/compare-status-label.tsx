import type { Translate } from './refs-types';

/** Localise a GitHub compare-status value; unknown values pass through raw. */
export function compareStatusLabel(t: Translate, value: string) {
  const known: Record<string, string> = {
    identical: 'Identical',
    ahead: 'Ahead',
    behind: 'Behind',
    diverged: 'Diverged',
  };
  const key = known[value];
  return key ? t(`repository.refs.compare${key}`) : value;
}
