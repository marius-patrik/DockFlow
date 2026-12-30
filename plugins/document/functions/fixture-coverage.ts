import {
  DOCUMENT_PARITY_SECTIONS,
  type DocumentFixture,
  FIXTURE_CORPUS,
  type FixtureCoverage,
} from './verification';

/** Prove the corpus covers every parity section exactly once. */
export function fixtureCoverage(corpus: DocumentFixture[] = FIXTURE_CORPUS): FixtureCoverage {
  const counts = new Map<number, number>();
  for (const item of corpus) counts.set(item.section, (counts.get(item.section) ?? 0) + 1);
  const all = DOCUMENT_PARITY_SECTIONS.map((entry) => entry.section);
  const coveredSections = all.filter((section) => (counts.get(section) ?? 0) >= 1);
  const missingSections = all.filter((section) => !counts.has(section));
  const duplicateSections = all.filter((section) => (counts.get(section) ?? 0) > 1);
  return {
    totalSections: all.length,
    coveredSections,
    missingSections,
    duplicateSections,
    fixtureCount: corpus.length,
    complete: missingSections.length === 0 && duplicateSections.length === 0,
  };
}
