import { describe, expect, test } from 'bun:test';
import {
  BIBLIOGRAPHY_NAMESPACE,
  bibliographyFieldIssues,
  bibliographySourcesIssues,
  bibliographySourcesPartToRecords,
  bibliographyXmlSourceToSourceRecord,
  citationStyleForSourcesPart,
  filterBibliographySources,
  normalizeBibliographySourcesPart,
  parseBibliographyField,
  parseBibliographySourcesXml,
  serializeBibliographyField,
  serializeBibliographySourcesXml,
  sourceRecordsToBibliographySourcesPart,
  sourceRecordToBibliographyXmlSource,
} from '../../../packages/client/src/lib/document/bibliography-field';

const WORD_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<b:Sources SelectedStyle="\\APA.XSL" StyleName="APA" xmlns:b="${BIBLIOGRAPHY_NAMESPACE}">
  <b:Source>
    <b:Tag>Smi20</b:Tag>
    <b:SourceType>Book</b:SourceType>
    <b:Guid>{12345678-1234-1234-1234-1234567890AB}</b:Guid>
    <b:LCID>1033</b:LCID>
    <b:Author>
      <b:Author>
        <b:NameList>
          <b:Person><b:Last>Smith</b:Last><b:First>John</b:First><b:Middle>Q</b:Middle></b:Person>
          <b:Person><b:Last>Doe</b:Last><b:First>Jane</b:First></b:Person>
        </b:NameList>
      </b:Author>
      <b:Editor>
        <b:NameList>
          <b:Person><b:Last>Editor</b:Last><b:First>Ed</b:First></b:Person>
        </b:NameList>
      </b:Editor>
    </b:Author>
    <b:Title>Fish &amp; Chips &lt;Deluxe&gt;</b:Title>
    <b:Year>2020</b:Year>
    <b:Publisher>Acme</b:Publisher>
    <b:City>Praha</b:City>
    <b:StandardNumber>978-80-000-0000-0</b:StandardNumber>
  </b:Source>
  <b:Source>
    <b:Tag>Who24</b:Tag>
    <b:SourceType>InternetSite</b:SourceType>
    <b:Author>
      <b:Author><b:Corporate>World Health Organization</b:Corporate></b:Author>
    </b:Author>
    <b:Title>Report</b:Title>
    <b:URL>https://example.test/a?b=1&amp;c=2</b:URL>
    <b:YearAccessed>2026</b:YearAccessed>
    <b:MonthAccessed>1</b:MonthAccessed>
    <b:DayAccessed>2</b:DayAccessed>
  </b:Source>
</b:Sources>`;

describe('document BIBLIOGRAPHY field round-trip', () => {
  test('parses bare, locale, filter and tag forms', () => {
    expect(parseBibliographyField(' BIBLIOGRAPHY ').field).toEqual({
      localeId: '',
      filterLocaleId: '',
      sourceTag: '',
    });
    expect(parseBibliographyField('{ BIBLIOGRAPHY \\l 2058 }').field?.localeId).toBe('2058');
    expect(parseBibliographyField('BIBLIOGRAPHY \\f 1041 \\l en-US \\m Smi20').field).toEqual({
      localeId: 'en-US',
      filterLocaleId: '1041',
      sourceTag: 'Smi20',
    });
    expect(parseBibliographyField('bibliography \\L 1033').field?.localeId).toBe('1033');
  });

  test('serialize is canonical and round-trips exactly', () => {
    const instruction = 'BIBLIOGRAPHY \\l 1033 \\f 1041 \\m Smi20';
    const parsed = parseBibliographyField(instruction);
    expect(parsed.issues).toEqual([]);
    expect(serializeBibliographyField(parsed.field)).toBe(instruction);
    expect(parseBibliographyField(serializeBibliographyField(parsed.field)).field).toEqual(
      parsed.field,
    );
    expect(serializeBibliographyField({})).toBe('BIBLIOGRAPHY');
    expect(serializeBibliographyField({ localeId: 'not a locale!' })).toBe('');
    expect(bibliographyFieldIssues({ sourceTag: 'has space' }).join(' ')).toContain('source tag');
  });

  test('refuses by name instead of dropping data', () => {
    const cases: Array<[string, string]> = [
      ['', 'empty field instruction'],
      ['CITATION Smi20', 'not a BIBLIOGRAPHY field: CITATION'],
      ['BIBLIOGRAPHY Smi20', 'unexpected argument: Smi20'],
      ['BIBLIOGRAPHY \\z 1', 'unknown switch \\z'],
      ['BIBLIOGRAPHY \\l 1033 \\l 2058', 'duplicate switch \\l'],
      ['BIBLIOGRAPHY \\f', 'switch \\f missing its argument'],
      ['BIBLIOGRAPHY \\l "unterminated', 'unterminated quoted string'],
      ['BIBLIOGRAPHY \\l 123456', 'not an LCID or language tag'],
      ['BIBLIOGRAPHY \\m "has space"', 'source tag contains whitespace'],
    ];
    for (const [instruction, issue] of cases) {
      const result = parseBibliographyField(instruction);
      expect(result.field).toBeNull();
      expect(result.issues.join(' ')).toContain(issue);
    }
    expect(parseBibliographyField(42).field).toBeNull();
  });

  test('filter semantics: \\m exact tag, \\f keeps Default + matching locale', () => {
    const { part } = parseBibliographySourcesXml(WORD_XML);
    expect(part).not.toBeNull();
    const tags = (field: unknown): string[] =>
      filterBibliographySources(part, field).map((source) => source.tag);
    expect(tags({})).toEqual(['Smi20', 'Who24']);
    expect(tags({ sourceTag: 'Who24' })).toEqual(['Who24']);
    expect(tags({ sourceTag: 'who24' })).toEqual([]);
    // Smi20 is LCID 1033, Who24 is Default (no LCID).
    expect(tags({ filterLocaleId: '1041' })).toEqual(['Who24']);
    expect(tags({ filterLocaleId: '1033' })).toEqual(['Smi20', 'Who24']);
    expect(tags({ localeId: '1041' })).toEqual(['Smi20', 'Who24']);
  });
});

describe('document bibliography sources XML round-trip', () => {
  test('parses a Word-shaped part with persons, editor, corporate, entities', () => {
    const { part, issues } = parseBibliographySourcesXml(WORD_XML);
    expect(issues).toEqual([]);
    expect(part?.selectedStyle).toBe('\\APA.XSL');
    expect(part?.styleName).toBe('APA');
    expect(citationStyleForSourcesPart(part)).toBe('apa');
    const [book, site] = part?.sources ?? [];
    expect(book?.tag).toBe('Smi20');
    expect(book?.guid).toBe('{12345678-1234-1234-1234-1234567890AB}');
    expect(book?.lcid).toBe('1033');
    expect(book?.contributors.Author).toEqual([
      { kind: 'person', last: 'Smith', first: 'John', middle: 'Q' },
      { kind: 'person', last: 'Doe', first: 'Jane', middle: '' },
    ]);
    expect(book?.contributors.Editor).toEqual([
      { kind: 'person', last: 'Editor', first: 'Ed', middle: '' },
    ]);
    expect(book?.fields.Title).toBe('Fish & Chips <Deluxe>');
    expect(book?.fields.StandardNumber).toBe('978-80-000-0000-0');
    expect(site?.contributors.Author).toEqual([
      { kind: 'corporate', name: 'World Health Organization' },
    ]);
    expect(site?.fields.URL).toBe('https://example.test/a?b=1&c=2');
  });

  test('serialize→parse is exact, incl. mixed contributor order', () => {
    const { part } = parseBibliographySourcesXml(WORD_XML);
    const xml = serializeBibliographySourcesXml(part);
    expect(xml).toContain(`xmlns:b="${BIBLIOGRAPHY_NAMESPACE}"`);
    expect(parseBibliographySourcesXml(xml).part).toEqual(part);

    const mixed = normalizeBibliographySourcesPart({
      styleName: 'MLA',
      sources: [
        {
          tag: 'Mix1',
          sourceType: 'Misc',
          contributors: {
            Author: [
              { kind: 'person', last: 'A', first: '', middle: '' },
              { kind: 'corporate', name: 'Acme & Co' },
              { kind: 'person', last: 'B', first: '', middle: '' },
            ],
          },
          fields: { Title: 'A > B "quoted"' },
        },
      ],
    });
    const roundTripped = parseBibliographySourcesXml(serializeBibliographySourcesXml(mixed));
    expect(roundTripped.issues).toEqual([]);
    expect(roundTripped.part).toEqual(mixed);
  });

  test('default namespace and CDATA parse; empty part serialises', () => {
    const xml = `<Sources xmlns="${BIBLIOGRAPHY_NAMESPACE}" StyleName="Chicago"><Source><Tag>X1</Tag><SourceType>Report</SourceType><Title><![CDATA[A < B & C]]></Title></Source></Sources>`;
    const { part, issues } = parseBibliographySourcesXml(xml);
    expect(issues).toEqual([]);
    expect(part?.sources[0]?.fields.Title).toBe('A < B & C');
    expect(citationStyleForSourcesPart(part)).toBe('chicago');
    expect(
      parseBibliographySourcesXml(serializeBibliographySourcesXml({ sources: [] })).part,
    ).toEqual({ selectedStyle: '', styleName: '', uri: '', sources: [] });
  });

  test('refuses by name instead of dropping data', () => {
    const wrap = (inner: string, attrs = ''): string =>
      `<b:Sources xmlns:b="${BIBLIOGRAPHY_NAMESPACE}"${attrs}>${inner}</b:Sources>`;
    const source = (inner: string): string => wrap(`<b:Source>${inner}</b:Source>`);
    const cases: Array<[string, string]> = [
      ['', 'empty bibliography sources XML'],
      ['<b:Source/>', 'expected b:Sources'],
      [
        `<b:Sources xmlns:b="urn:other"><b:Source/></b:Sources>`,
        'not in the bibliography namespace',
      ],
      [wrap('', ' Bogus="1"'), 'unknown b:Sources attribute: Bogus'],
      [source('<b:SourceType>Book</b:SourceType>'), 'missing b:Tag'],
      [source('<b:Tag>has space</b:Tag><b:SourceType>Book</b:SourceType>'), 'b:Tag contains'],
      [source('<b:Tag>X1</b:Tag><b:SourceType>Scroll</b:SourceType>'), 'unknown b:SourceType'],
      [
        wrap(
          '<b:Source><b:Tag>X1</b:Tag><b:SourceType>Book</b:SourceType></b:Source>' +
            '<b:Source><b:Tag>X1</b:Tag><b:SourceType>Book</b:SourceType></b:Source>',
        ),
        'duplicate b:Tag: X1',
      ],
      [
        source(
          '<b:Tag>X1</b:Tag><b:SourceType>Book</b:SourceType><b:Title>a</b:Title><b:Title>b</b:Title>',
        ),
        'duplicate b:Title',
      ],
      [
        source('<b:Tag>X1</b:Tag><b:SourceType>Book</b:SourceType><b:Guid>nope</b:Guid>'),
        'malformed b:Guid',
      ],
      [
        source('<b:Tag>X1</b:Tag><b:SourceType>Book</b:SourceType><b:LCID>en</b:LCID>'),
        'b:LCID is not numeric',
      ],
      [
        source('<b:Tag>X1</b:Tag><b:SourceType>Book</b:SourceType><b:Title><b:Sub/></b:Title>'),
        'contains nested elements',
      ],
      [
        source('<b:Tag>X1</b:Tag><b:SourceType>Book</b:SourceType><b:Title>a &bogus; b</b:Title>'),
        'unknown XML entity',
      ],
      [
        `<b:Sources xmlns:b="${BIBLIOGRAPHY_NAMESPACE}"><b:Source></b:Sources>`,
        'mismatched closing tag',
      ],
      [`<!DOCTYPE x>${wrap('')}`, 'DOCTYPE is not part'],
    ];
    for (const [xml, issue] of cases) {
      const result = parseBibliographySourcesXml(xml);
      expect(result.part).toBeNull();
      expect(result.issues.join(' ')).toContain(issue);
    }
    expect(parseBibliographySourcesXml(42).part).toBeNull();
    expect(
      bibliographySourcesIssues({
        sources: [{ tag: 'X1', sourceType: 'Book', fields: { Tag: 'y' } }],
      }).join(' '),
    ).toContain('belongs in its own property');
    expect(serializeBibliographySourcesXml({ sources: [{ tag: '', sourceType: 'Book' }] })).toBe(
      '',
    );
  });

  test('seeded property: generated parts round-trip exactly', () => {
    let seed = 0x2f6e2b1;
    const next = (): number => {
      seed = (seed * 1103515245 + 12345) % 0x80000000;
      return seed / 0x80000000;
    };
    const pick = <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)] as T;
    const types = ['Book', 'JournalArticle', 'InternetSite', 'Report', 'Film', 'Misc'] as const;
    const fieldNames = ['Title', 'Year', 'Publisher', 'Pages', 'URL', 'Doi', 'Comments'] as const;
    for (let round = 0; round < 60; round += 1) {
      const sources = Array.from({ length: 1 + Math.floor(next() * 4) }, (_, index) => {
        const fields: Record<string, string> = {};
        for (const name of fieldNames) {
          if (next() < 0.5) fields[name] = `v${round}-${index} & <${name}> "q"`;
        }
        return {
          tag: `T${round}x${index}`,
          sourceType: pick(types),
          guid: '',
          lcid: next() < 0.5 ? '' : '1029',
          contributors: {
            Author: [
              { kind: 'person', last: `Novák${index}`, first: 'Jan', middle: '' },
              ...(next() < 0.5 ? [{ kind: 'corporate', name: `Ústav ${index}` }] : []),
            ],
          },
          fields,
        };
      });
      const part = normalizeBibliographySourcesPart({
        selectedStyle: '\\APA.XSL',
        styleName: 'APA',
        sources,
      });
      expect(bibliographySourcesIssues(part)).toEqual([]);
      const parsed = parseBibliographySourcesXml(serializeBibliographySourcesXml(part));
      expect(parsed.issues).toEqual([]);
      expect(parsed.part).toEqual(part);
    }
  });
});

describe('document bibliography SourceRecord conversion', () => {
  test('record → XML source → record is exact for mapped fields', () => {
    const record = {
      id: 'Smi20',
      type: 'journal' as const,
      authors: ['Smith, John', 'Jane Doe'],
      title: 'On Things',
      year: '2020',
      publisher: '',
      city: '',
      journal: 'Journal of Things',
      volume: '4',
      issue: '2',
      pages: '10-20',
      url: 'https://example.test',
      accessed: '2026-01-02',
      placeholder: false,
    };
    const { value: source, losses } = sourceRecordToBibliographyXmlSource(record);
    expect(losses).toEqual([]);
    expect(source.sourceType).toBe('JournalArticle');
    expect(source.fields).toMatchObject({
      JournalName: 'Journal of Things',
      YearAccessed: '2026',
      MonthAccessed: '1',
      DayAccessed: '2',
    });
    const back = bibliographyXmlSourceToSourceRecord(source);
    expect(back.losses).toEqual([]);
    expect(back.value).toEqual({ ...record, authors: ['Smith, John', 'Doe, Jane'] });
  });

  test('unmapped XML data is named as losses, never silently dropped', () => {
    const { part } = parseBibliographySourcesXml(WORD_XML);
    const { value: records, losses } = bibliographySourcesPartToRecords(part);
    expect(records[0]).toMatchObject({
      id: 'Smi20',
      type: 'book',
      authors: ['Smith, John Q', 'Doe, Jane'],
      title: 'Fish & Chips <Deluxe>',
      year: '2020',
    });
    expect(records[1]).toMatchObject({
      id: 'Who24',
      type: 'website',
      authors: ['World Health Organization'],
      accessed: '2026-01-02',
    });
    const joined = losses.join('\n');
    expect(joined).toContain('Smi20: b:Guid is not carried');
    expect(joined).toContain('Smi20: b:LCID 1033 is not carried');
    expect(joined).toContain('Smi20: contributor role b:Editor is not carried');
    expect(joined).toContain('Smi20: field b:StandardNumber is not carried');
    expect(joined).toContain('Who24: corporate author becomes a plain author string');
  });

  test('records → part carries style attributes; placeholder loss named', () => {
    const { value: part, losses } = sourceRecordsToBibliographySourcesPart(
      [
        { id: 'A1', type: 'book', authors: ['Smith, John'], title: 'T', year: '2020' },
        { id: 'P1', type: 'other', authors: [], title: '', placeholder: true },
      ],
      'mla',
    );
    expect(part.selectedStyle).toBe('\\MLA.XSL');
    expect(part.styleName).toBe('MLA');
    expect(citationStyleForSourcesPart(part)).toBe('mla');
    expect(losses.join(' ')).toContain('P1: placeholder flag has no bibliography XML equivalent');
    expect(parseBibliographySourcesXml(serializeBibliographySourcesXml(part)).part).toEqual(part);
    expect(citationStyleForSourcesPart({ styleName: 'GOST - Title Sort' })).toBeNull();
  });
});
