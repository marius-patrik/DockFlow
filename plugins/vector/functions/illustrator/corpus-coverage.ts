import { FIXTURE_CORPUS, type FixtureEntry } from './verification';

export function corpusCoverage(corpus: FixtureEntry[] = FIXTURE_CORPUS) {
  const sections = new Set(corpus.map((f) => f.section));
  const formats = new Set(corpus.map((f) => f.format));
  return {
    fixtures: corpus.length,
    sections: sections.size,
    formats: [...formats].sort(),
    illustratorAuthored: corpus.filter((f) => f.provenance === 'illustrator-authored').length,
    complete: sections.size >= 26 && formats.size >= 4,
  };
}
