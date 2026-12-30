import { describe, expect, test } from 'bun:test';
import {
  buildIndexFieldInstruction,
  compareIndexText,
  DEFAULT_INDEX_OPTIONS,
  effectiveIndexLeader,
  formatIndexEntries,
  indexPageRefKey,
  joinIndexPageRefs,
  layoutIndexColumns,
  normalizeIndexOptions,
  parseIndexFieldInstruction,
  parseIndexOptions,
  sortIndexEntries,
} from '../../../packages/client/src/lib/document/index-options';
import type { IndexEntry } from '../../../packages/client/src/lib/document/references';

const entry = (main: string, subs: string[] = [], crossReference = ''): IndexEntry => ({
  main,
  subentries: subs.map((sub) => ({ sub, count: 1 })),
  count: 1,
  crossReference,
});

describe('normalizeIndexOptions', () => {
  test('defaults and junk tolerance', () => {
    expect(normalizeIndexOptions(undefined)).toEqual(DEFAULT_INDEX_OPTIONS);
    expect(normalizeIndexOptions('junk')).toEqual(DEFAULT_INDEX_OPTIONS);
    const normalized = normalizeIndexOptions({
      type: 'sideways',
      columns: 99,
      language: 'xx',
      leader: 'stars',
      entryPageSeparator: '',
    });
    expect(normalized.type).toBe('indented');
    expect(normalized.columns).toBe(4);
    expect(normalized.language).toBe('en');
    expect(normalized.leader).toBe('dots');
    expect(normalized.entryPageSeparator).toBe(', ');
    expect(normalizeIndexOptions({ columns: 0 }).columns).toBe(1);
    expect(normalizeIndexOptions({ columns: 2.6 }).columns).toBe(3);
  });
});

describe('parseIndexOptions (strict)', () => {
  test('accepts valid partial options, refuses invalid by name', () => {
    const ok = parseIndexOptions({ type: 'run-in', columns: 3, language: 'cs' });
    expect(ok.ok && ok.options.type).toBe('run-in');
    expect(ok.ok && ok.options.columns).toBe(3);
    expect(parseIndexOptions(null)).toEqual({
      ok: false,
      error: 'index options must be an object',
    });
    expect(parseIndexOptions({ columns: 5 })).toEqual({
      ok: false,
      error: 'index columns must be an integer 1–4: 5',
    });
    expect(parseIndexOptions({ columns: 1.5 }).ok).toBe(false);
    const badType = parseIndexOptions({ type: 'grid' });
    expect(!badType.ok && badType.error).toContain('unsupported index type');
    const badLanguage = parseIndexOptions({ language: 'xx' });
    expect(!badLanguage.ok && badLanguage.error).toContain('unsupported index language');
    expect(parseIndexOptions({ pageSeparator: '' }).ok).toBe(false);
  });
});

describe('sorting', () => {
  test('letter-by-letter vs word-by-word differ on spaces', () => {
    // Letter-by-letter: "newyork" < "newark..."? compare folded keys:
    // "new york" -> newyork, "newark" -> newark; newark < newyork.
    expect(
      compareIndexText('New York', 'Newark', { language: 'en', sort: 'letter-by-letter' }),
    ).toBeGreaterThan(0);
    // Word-by-word: "new" is a complete word, sorts before "newark".
    expect(
      compareIndexText('New York', 'Newark', { language: 'en', sort: 'word-by-word' }),
    ).toBeLessThan(0);
  });

  test('sortIndexEntries sorts mains and subentries, diacritics folded', () => {
    const sorted = sortIndexEntries(
      [entry('Žluva', ['kůň', 'auto']), entry('apple'), entry('Ábel')],
      DEFAULT_INDEX_OPTIONS,
    );
    expect(sorted.map((e) => e.main)).toEqual(['Ábel', 'apple', 'Žluva']);
    expect(sorted[2]?.subentries.map((s) => s.sub)).toEqual(['auto', 'kůň']);
  });
});

describe('formatIndexEntries', () => {
  test('indented type: subentries on own lines, page refs joined', () => {
    const lines = formatIndexEntries(
      [entry('Cats', ['breeds', 'care']), entry('Dogs')],
      DEFAULT_INDEX_OPTIONS,
      { cats: [3, [7, 9]], 'cats/breeds': [4] },
    );
    expect(lines.map((l) => [l.text, l.level, l.kind])).toEqual([
      ['Cats, 3, 7–9', 0, 'entry'],
      ['breeds, 4', 1, 'subentry'],
      ['care', 1, 'subentry'],
      ['Dogs', 0, 'entry'],
    ]);
  });

  test('run-in type folds subentries after a colon', () => {
    const lines = formatIndexEntries(
      [entry('Cats', ['breeds', 'care'])],
      { ...DEFAULT_INDEX_OPTIONS, type: 'run-in' },
      { cats: [3], 'cats/care': [5] },
    );
    expect(lines).toHaveLength(1);
    expect(lines[0]?.text).toBe('Cats, 3: breeds; care, 5');
  });

  test('cross-reference renders See and drops page refs', () => {
    const lines = formatIndexEntries([entry('Felines', [], 'Cats')], DEFAULT_INDEX_OPTIONS, {
      felines: [1],
    });
    expect(lines[0]?.text).toBe('Felines. See Cats.');
  });

  test('letter headings group by folded first letter', () => {
    const lines = formatIndexEntries([entry('Ábel'), entry('apple'), entry('Cat')], {
      ...DEFAULT_INDEX_OPTIONS,
      letterHeadings: true,
    });
    expect(lines.map((l) => l.text)).toEqual(['A', 'Ábel', 'apple', 'C', 'Cat']);
    expect(lines[0]?.kind).toBe('letter-heading');
  });

  test('format gallery changes presentation, not content', () => {
    const modern = formatIndexEntries([entry('Cats')], {
      ...DEFAULT_INDEX_OPTIONS,
      format: 'modern',
    });
    expect(modern[0]).toMatchObject({ text: 'CATS', bold: true });
    const bulleted = formatIndexEntries([entry('Cats', ['care'])], {
      ...DEFAULT_INDEX_OPTIONS,
      format: 'bulleted',
    });
    expect(bulleted.map((l) => l.text)).toEqual(['• Cats', '• care']);
    const formal = formatIndexEntries([entry('Cats', ['care'])], {
      ...DEFAULT_INDEX_OPTIONS,
      format: 'formal',
    });
    expect(formal[0]?.italic).toBe(true);
    expect(formal[1]?.italic).toBe(true);
  });

  test('no page refs supplied means none invented', () => {
    const lines = formatIndexEntries([entry('Cats')], {
      ...DEFAULT_INDEX_OPTIONS,
      rightAlignPageNumbers: true,
    });
    expect(lines[0]?.text).toBe('Cats');
  });
});

describe('right-align page numbers + leader', () => {
  test('leader fills to width; effective leader needs right-align', () => {
    const options = {
      ...DEFAULT_INDEX_OPTIONS,
      rightAlignPageNumbers: true,
      leader: 'dots' as const,
    };
    expect(effectiveIndexLeader(options)).toBe('dots');
    expect(effectiveIndexLeader(DEFAULT_INDEX_OPTIONS)).toBe('none');
    const joined = joinIndexPageRefs('Cats', [12], options, 20);
    expect(joined).toBe('Cats..............12');
    expect(joined).toHaveLength(20);
    const dashes = joinIndexPageRefs('Cats', [12], { ...options, leader: 'dashes' }, 12);
    expect(dashes).toBe('Cats------12');
    // Text already wider than width still gets one leader char.
    expect(joinIndexPageRefs('Long entry name', [1], options, 10)).toBe('Long entry name.1');
  });

  test('custom separators are honoured', () => {
    const options = {
      ...DEFAULT_INDEX_OPTIONS,
      entryPageSeparator: ' ',
      pageSeparator: '; ',
      rangeSeparator: '-',
    };
    expect(joinIndexPageRefs('Cats', [3, [7, 9]], options)).toBe('Cats 3; 7-9');
  });
});

describe('layoutIndexColumns', () => {
  test('balanced column-major distribution', () => {
    const lines = formatIndexEntries(
      ['A', 'B', 'C', 'D', 'E'].map((main) => entry(main)),
      DEFAULT_INDEX_OPTIONS,
    );
    const columns = layoutIndexColumns(lines, 2);
    expect(columns.map((c) => c.map((l) => l.text))).toEqual([
      ['A', 'B', 'C'],
      ['D', 'E'],
    ]);
    expect(layoutIndexColumns(lines, 1)).toHaveLength(1);
    expect(layoutIndexColumns([], 3)).toEqual([[]]);
  });

  test('a letter heading does not end a column alone', () => {
    const lines = formatIndexEntries(
      [entry('Apple'), entry('Avocado'), entry('Cat'), entry('Cow')],
      { ...DEFAULT_INDEX_OPTIONS, letterHeadings: true },
    );
    // Lines: A, Apple, Avocado, C, Cat, Cow -> naive split 3/3 would
    // strand nothing; force the stranded case with 2 columns over
    // A, Apple, C, Cat (perColumn 2 would end col 1 at Apple, fine)
    // and check the invariant generally:
    for (const column of layoutIndexColumns(lines, 2)) {
      expect(column[column.length - 1]?.kind).not.toBe('letter-heading');
    }
    const stranded = formatIndexEntries(
      [entry('Apple'), entry('Cat'), entry('Cow'), entry('Dog')],
      { ...DEFAULT_INDEX_OPTIONS, letterHeadings: true },
    );
    // A, Apple, C, Cat, Cow, D, Dog = 7 lines, perColumn 4 ends on Cat.
    const columns = layoutIndexColumns(stranded, 2);
    expect(columns.flat().map((l) => l.text)).toEqual(stranded.map((l) => l.text));
    for (const column of columns) {
      expect(column[column.length - 1]?.kind).not.toBe('letter-heading');
    }
  });
});

describe('INDEX field instruction round-trip', () => {
  test('defaults write a bare instruction; non-defaults write switches', () => {
    expect(buildIndexFieldInstruction({ ...DEFAULT_INDEX_OPTIONS, columns: 1 })).toBe('INDEX');
    expect(buildIndexFieldInstruction(DEFAULT_INDEX_OPTIONS)).toBe('INDEX \\c "2"');
    expect(
      buildIndexFieldInstruction({
        ...DEFAULT_INDEX_OPTIONS,
        type: 'run-in',
        columns: 3,
        language: 'cs',
        letterHeadings: true,
        entryPageSeparator: ' ',
        pageSeparator: '; ',
        rangeSeparator: '-',
      }),
    ).toBe('INDEX \\c "3" \\e " " \\g "-" \\h "A" \\l "; " \\r \\z "cs"');
  });

  test('parse(build(options)) preserves the encoded subset', () => {
    const options = {
      ...DEFAULT_INDEX_OPTIONS,
      type: 'run-in' as const,
      columns: 4,
      language: 'sk' as const,
      letterHeadings: true,
      entryPageSeparator: ': ',
      pageSeparator: ' ',
      rangeSeparator: '—',
    };
    const parsed = parseIndexFieldInstruction(buildIndexFieldInstruction(options));
    expect(parsed.ok && parsed.options).toMatchObject({
      type: 'run-in',
      columns: 4,
      language: 'sk',
      letterHeadings: true,
      entryPageSeparator: ': ',
      pageSeparator: ' ',
      rangeSeparator: '—',
    });
    const bare = parseIndexFieldInstruction('INDEX');
    expect(bare.ok && bare.options.columns).toBe(1);
    expect(bare.ok && bare.options.type).toBe('indented');
  });

  test('unmodelled switches and junk are named refusals', () => {
    const bookmark = parseIndexFieldInstruction('INDEX \\b "Chapter1" \\c "2"');
    expect(!bookmark.ok && bookmark.error).toContain('unsupported INDEX field switch: \\b');
    expect(parseIndexFieldInstruction('TOC \\o "1-3"').ok).toBe(false);
    expect(parseIndexFieldInstruction('INDEX \\c "many"').ok).toBe(false);
    expect(parseIndexFieldInstruction('INDEX \\c "9"').ok).toBe(false);
    expect(parseIndexFieldInstruction('INDEX trailing').ok).toBe(false);
    const badLanguage = parseIndexFieldInstruction('INDEX \\z "xx"');
    expect(!badLanguage.ok && badLanguage.error).toContain('unsupported index language');
  });
});

describe('indexPageRefKey', () => {
  test('folds diacritics for main and subentry keys', () => {
    expect(indexPageRefKey('Žluva')).toBe('zluva');
    expect(indexPageRefKey('Žluva', 'Kůň')).toBe('zluva/kun');
  });
});
