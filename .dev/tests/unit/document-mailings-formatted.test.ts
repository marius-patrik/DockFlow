import { describe, expect, test } from 'bun:test';
import { normalizeHeaderFooter } from '../../../packages/client/src/lib/document/header-footer';
import { parseRecipientText } from '../../../packages/client/src/lib/document/mailings';
import {
  formattedDocumentText,
  formattedMergeFields,
  mergeToFormattedDocument,
} from '../../../packages/client/src/lib/document/mailings-formatted';
import { collectSections } from '../../../packages/client/src/lib/document/sections';
import type { PageSetup, TiptapNode } from '../../../packages/client/src/lib/document-types';

const table = parseRecipientText(
  [
    'FirstName,LastName,Address1,City,PostalCode,Email,Company',
    'Ján,Novák,Hlavná 1,Bratislava,81101,jan@example.sk,Acme',
    'Eva,Horváthová,,Košice,04001,eva@example.sk,',
    'Peter,Kováč,Lesná 9,Žilina,01001,peter@example.sk,Beta',
  ].join('\n'),
);
table.included[2] = false;

const setup: PageSetup = {
  paper: 'a4',
  marginCm: 2,
  fontFamily: 'DejaVu Serif',
  fontSizePt: 11,
  header: 'For «FirstName»',
  footer: '',
  pageNumbers: true,
  headerFooter: normalizeHeaderFooter(null, {
    header: 'For «FirstName»',
    footer: '',
    pageNumbers: true,
  }),
};

const template: TiptapNode = {
  type: 'doc',
  content: [
    {
      type: 'heading',
      attrs: { level: 1, id: 'title' },
      content: [
        { type: 'text', text: 'Dear «First', marks: [{ type: 'bold' }] },
        { type: 'text', text: 'Name»' },
      ],
    },
    {
      type: 'paragraph',
      attrs: { textAlign: 'justify' },
      content: [{ type: 'text', text: '«AddressBlock»', marks: [{ type: 'italic' }] }],
    },
    {
      type: 'paragraph',
      content: [{ type: 'text', text: '«Company»' }],
    },
    {
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Record {{MergeRecord}} — ' },
        {
          type: 'text',
          text: 'write to «Email»',
          marks: [{ type: 'link', attrs: { href: 'mailto:{{Email}}' } }],
        },
        { type: 'text', text: ' or see ' },
        {
          type: 'text',
          text: 'the title',
          marks: [{ type: 'link', attrs: { href: '#title' } }],
        },
      ],
    },
  ],
};

const blocks = (doc: TiptapNode) => doc.content ?? [];
const textOf = (node: TiptapNode | undefined) =>
  (node?.content ?? [])
    .map((child) => child.text ?? (child.type === 'hardBreak' ? '\n' : ''))
    .join('');

describe('document mailings formatted merge', () => {
  test('preserves marks/attrs, resolves split placeholders, joins records by section break', () => {
    const result = mergeToFormattedDocument(template, table, { pageSetup: setup });
    expect(result.skipped).toEqual([2]);
    expect(result.records).toHaveLength(2);
    expect(result.fieldsUsed).toEqual([
      'AddressBlock',
      'Company',
      'Email',
      'FirstName',
      'MergeRecord',
    ]);
    expect(result.issues).toEqual([]);

    const first = blocks(result.document);
    // Heading: placeholder split across bold/plain runs; value takes the
    // marks of the run it starts in, literal prefix keeps its own.
    expect(first[0]?.type).toBe('heading');
    expect(first[0]?.attrs).toEqual({ level: 1, id: 'title' });
    expect(first[0]?.content).toEqual([
      { type: 'text', text: 'Dear ', marks: [{ type: 'bold' }] },
      { type: 'text', text: 'Ján', marks: [{ type: 'bold' }] },
    ]);
    // Address block: multi-line value becomes hard breaks, italic kept,
    // paragraph alignment untouched.
    expect(first[1]?.attrs).toEqual({ textAlign: 'justify' });
    expect(textOf(first[1])).toBe('Ján Novák\nAcme\nHlavná 1\n81101 Bratislava');
    expect(first[1]?.content?.[0]?.marks).toEqual([{ type: 'italic' }]);
    expect(first[1]?.content?.some((child) => child.type === 'hardBreak')).toBe(true);
    // Company paragraph present for record 1, suppressed for record 2.
    expect(textOf(first[2])).toBe('Acme');
    expect(textOf(first[3])).toContain('Record 1 — write to jan@example.sk');

    const separator = first[4];
    expect(separator?.type).toBe('sectionBreak');
    expect(separator?.attrs?.startType).toBe('next-page');
    const separatorProps = separator?.attrs?.properties as {
      paper?: string;
      marginCm?: number;
      headerFooter?: { linkToPrevious: boolean; header: { center: string } };
    };
    expect(separatorProps.paper).toBe('a4');
    expect(separatorProps.marginCm).toBe(2);
    expect(separatorProps.headerFooter?.linkToPrevious).toBe(false);
    expect(separatorProps.headerFooter?.header.center).toBe('For Ján');

    // Second record: no Company paragraph, ids uniquified, anchor and
    // mailto hrefs follow, header/footer rendered for the last record.
    const second = first.slice(5);
    expect(second.map((node) => node.type)).toEqual(['heading', 'paragraph', 'paragraph']);
    expect(second[0]?.attrs?.id).toBe('title--r2');
    expect(textOf(second[1])).toBe('Eva Horváthová\n04001 Košice');
    const links = (second[2]?.content ?? []).flatMap((child) => child.marks ?? []);
    expect(links).toContainEqual({ type: 'link', attrs: { href: 'mailto:eva@example.sk' } });
    expect(links).toContainEqual({ type: 'link', attrs: { href: '#title--r2' } });
    expect(result.pageSetup?.header).toBe('For Eva');
    expect(result.pageSetup?.headerFooter?.linkToPrevious).toBe(false);

    // The merged document really is two unlinked sections.
    const sections = collectSections(result.document, result.pageSetup ?? setup);
    expect(sections).toHaveLength(2);
    expect(sections.map((section) => section.effectiveHeaderFooter.header.center)).toEqual([
      'For Ján',
      'For Eva',
    ]);
    expect(sections[1]?.linkedToPrevious).toBe(false);
    expect(formattedDocumentText(result.document)).toContain('Dear Eva');
    expect(formattedDocumentText(result.document)).toContain('\f');
  });

  test('template internal sections keep properties and resolved headers per record', () => {
    const sectioned: TiptapNode = {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'Cover «LastName»' }] },
        {
          type: 'sectionBreak',
          attrs: {
            startType: 'continuous',
            properties: {
              marginCm: 1,
              headerFooter: normalizeHeaderFooter(null, {
                header: 'Cover of «FirstName»',
                footer: '',
                pageNumbers: false,
              }),
            },
          },
        },
        { type: 'paragraph', content: [{ type: 'text', text: 'Body «FirstName»' }] },
      ],
    };
    const result = mergeToFormattedDocument(sectioned, table, {
      pageSetup: setup,
      sectionStart: 'odd-page',
    });
    expect(result.records.map((record) => record.sections)).toEqual([2, 2]);
    const all = blocks(result.document);
    const breaks = all.filter((node) => node.type === 'sectionBreak');
    expect(breaks.map((node) => node.attrs?.startType)).toEqual([
      'continuous',
      'odd-page',
      'continuous',
    ]);
    const coverProps = breaks[0]?.attrs?.properties as {
      marginCm?: number;
      headerFooter?: { header: { center: string }; linkToPrevious: boolean };
    };
    expect(coverProps.marginCm).toBe(1);
    expect(coverProps.headerFooter?.header.center).toBe('Cover of Ján');
    expect(coverProps.headerFooter?.linkToPrevious).toBe(false);
    const sections = collectSections(result.document, result.pageSetup ?? setup);
    expect(sections).toHaveLength(4);
    expect(sections.every((section) => !section.linkedToPrevious)).toBe(true);
  });

  test('unknown fields are named, blank-line suppression is optional, junk is tolerated', () => {
    const withUnknown: TiptapNode = {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'Hi «Nickname»!' }] },
        { type: 'paragraph', content: [{ type: 'text', text: '«Company»' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'End' }] },
      ],
    };
    const kept = mergeToFormattedDocument(withUnknown, table, { keepUnknownFields: true });
    expect(kept.issues).toEqual([
      {
        index: 0,
        code: 'unknown-field',
        field: 'Nickname',
        message: 'Merge field "Nickname" is not in the recipient table.',
      },
      {
        index: 1,
        code: 'unknown-field',
        field: 'Nickname',
        message: 'Merge field "Nickname" is not in the recipient table.',
      },
    ]);
    expect(formattedDocumentText(kept.document)).toContain('Hi «Nickname»!');

    const unsuppressed = mergeToFormattedDocument(withUnknown, table, {
      suppressBlankLines: false,
    });
    expect(formattedDocumentText(unsuppressed.document)).toContain('Hi !');
    // Eva has no company: the paragraph survives as a blank line.
    expect(blocks(unsuppressed.document)).toHaveLength(7);

    const empty = mergeToFormattedDocument(null, { fields: [], records: [], included: [] });
    expect(empty.document).toEqual({ type: 'doc', content: [] });
    expect(empty.pageSetup).toBeNull();
    expect(empty.issues.map((entry) => entry.code)).toEqual([
      'empty-template',
      'no-included-records',
    ]);
    expect(formattedMergeFields(null)).toEqual([]);
    expect(formattedMergeFields(template)).toContain('FirstName');
  });

  test('tables and nested blocks merge in place; template is not mutated', () => {
    const before = JSON.stringify(template);
    const nested: TiptapNode = {
      type: 'doc',
      content: [
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: [
                {
                  type: 'tableCell',
                  content: [
                    { type: 'paragraph', content: [{ type: 'text', text: '«City»' }] },
                    { type: 'paragraph', content: [{ type: 'text', text: '«Company»' }] },
                  ],
                },
              ],
            },
          ],
        },
      ],
    };
    const result = mergeToFormattedDocument(nested, table);
    const cells = blocks(result.document)
      .filter((node) => node.type === 'table')
      .map((node) => node.content?.[0]?.content?.[0]);
    expect(cells[0]?.content).toHaveLength(2);
    // Eva: company paragraph suppressed, cell still holds the city.
    expect(cells[1]?.content).toHaveLength(1);
    expect(formattedDocumentText(result.document)).toContain('Košice');
    mergeToFormattedDocument(template, table, { pageSetup: setup });
    expect(JSON.stringify(template)).toBe(before);
  });
});
