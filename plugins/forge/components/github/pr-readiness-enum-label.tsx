import type { Translate } from './pr-readiness';

/** Localise a GitHub enum value; unknown values pass through raw. */
export function enumLabel(
  t: Translate,
  prefix: string,
  value: string,
  known: Record<string, string>,
) {
  const key = known[value];
  return key ? t(`repository.readiness.${prefix}${key}`) : value.toLowerCase().replaceAll('_', ' ');
}
