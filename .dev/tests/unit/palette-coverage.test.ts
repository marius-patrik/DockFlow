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

  test('every registered panel is palette-reachable by title words', () => {
    const entries = PANEL_IDS.map((id) => ({
      id,
      label: id,
      aliases: panelSearchAliases(id),
    }));
    expect(paletteCoverageOrphans(entries)).toEqual([]);
    expect(entries.map((entry) => entry.id)).toEqual([...PANEL_IDS]);
  });

  test('every settings field is palette-reachable by its haystack', () => {
    const entries = SETTINGS_SCHEMA.sections.flatMap((section) =>
      section.fields.map((field) => ({
        id: field.key,
        label: field.label,
        aliases: settingSearchHaystack(field, section),
      })),
    );
    expect(paletteCoverageOrphans(entries)).toEqual([]);
    // No hand-maintained field count: uniqueness is relative to the schema.
    expect(new Set(entries.map((entry) => entry.id)).size).toBe(entries.length);
  });
});
