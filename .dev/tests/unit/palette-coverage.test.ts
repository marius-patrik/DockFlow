import { describe, expect, test } from 'bun:test';
import { paletteCoverageOrphans } from '../../../packages/client/src/lib/palette/palette-coverage-orphans';

// Real panel/settings palette reachability is asserted once, as the
// palette leg of feature-reachability.test.ts; this file pins the
// orphan semantics themselves.
describe('paletteCoverageOrphans', () => {
  test('labelled, aliased, unique entries are all reachable', () => {
    expect(
      paletteCoverageOrphans([
        { id: 'a', label: 'Alpha', aliases: 'first' },
        { id: 'b', label: 'Beta', aliases: 'second' },
      ]),
    ).toEqual([]);
  });

  test('blank label, missing aliases and duplicate ids are orphans', () => {
    expect(
      paletteCoverageOrphans([
        { id: 'a', label: ' ', aliases: 'first' },
        { id: 'b', label: 'Beta', aliases: '' },
        { id: 'c', label: 'Gamma', aliases: 'third' },
        { id: 'c', label: 'Gamma again', aliases: 'third' },
      ]),
    ).toEqual(['a', 'b', 'c']);
  });

});
