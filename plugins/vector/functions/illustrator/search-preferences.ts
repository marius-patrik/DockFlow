import { PREFERENCE_CATALOGUE, type PreferenceField } from './preferences';

const fold = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Diacritics-folded search over section/field labels + keywords. */
export function searchPreferences(query: string): PreferenceField[] {
  const q = fold(query.trim());
  if (!q) return PREFERENCE_CATALOGUE.flatMap((s) => s.fields);
  return PREFERENCE_CATALOGUE.flatMap((section) =>
    section.fields.filter((f) => fold(`${section.label} ${f.label} ${f.keywords}`).includes(q)),
  );
}
