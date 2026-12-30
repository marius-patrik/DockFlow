import { describe, expect, test } from 'bun:test';
import { sourceStatistics } from '@dockflow/plugin-document/functions/source-statistics';
import { templatePreviewBlocks } from '@dockflow/plugin-document/functions/template-preview-blocks';
import { DOCUMENT_TEMPLATES } from '@dockflow/plugin-document/functions/templates';
import { tiptapBlockTexts } from '@dockflow/plugin-document/functions/tiptap-block-texts';
import { tiptapStatistics } from '@dockflow/plugin-document/functions/tiptap-statistics';

describe('document templates catalogue', () => {
  test('ships the seven gallery templates with labels and categories', () => {
    expect(Object.keys(DOCUMENT_TEMPLATES)).toEqual([
      'blank',
      'report',
      'letter',
      'resume',
      'meetingNotes',
      'proposal',
      'essay',
    ]);
    for (const template of Object.values(DOCUMENT_TEMPLATES)) {
      expect(template.label.length).toBeGreaterThan(0);
      expect(template.description.length).toBeGreaterThan(0);
      expect(['General', 'Business', 'Correspondence', 'Career', 'Education']).toContain(
        template.category,
      );
      expect((template.doc as { type: string }).type).toBe('doc');
    }
    expect(DOCUMENT_TEMPLATES.blank.category).toBe('General');
    expect(DOCUMENT_TEMPLATES.letter.category).toBe('Correspondence');
    expect(DOCUMENT_TEMPLATES.resume.category).toBe('Career');
    expect(DOCUMENT_TEMPLATES.essay.category).toBe('Education');
  });
});

describe('templatePreviewBlocks', () => {
  test('flattens headings, paragraphs and list items in document order', () => {
    const blocks = templatePreviewBlocks(DOCUMENT_TEMPLATES.report.doc);
    expect(blocks[0]).toEqual({ kind: 'heading', level: 1, text: 'Report title' });
    expect(blocks[1]).toEqual({ kind: 'paragraph', level: 1, text: 'Author · Date' });
    expect(blocks.filter((block) => block.kind === 'listItem').map((block) => block.text)).toEqual([
      'First finding',
      'Second finding',
      'First step',
      'Second step',
    ]);
    expect(blocks.filter((block) => block.kind === 'heading').map((block) => block.level)).toEqual([
      1, 2, 2, 2, 2, 2,
    ]);
  });

  test('blank template previews an untitled heading and an empty paragraph', () => {
    expect(templatePreviewBlocks(DOCUMENT_TEMPLATES.blank.doc)).toEqual([
      { kind: 'heading', level: 1, text: 'Untitled' },
      { kind: 'paragraph', level: 1, text: '' },
    ]);
  });

  test('honours the limit, including zero', () => {
    expect(templatePreviewBlocks(DOCUMENT_TEMPLATES.essay.doc, 3)).toHaveLength(3);
    expect(templatePreviewBlocks(DOCUMENT_TEMPLATES.essay.doc, 0)).toEqual([]);
    expect(templatePreviewBlocks(DOCUMENT_TEMPLATES.essay.doc).length).toBeLessThanOrEqual(14);
  });

  test('joins inline text nodes and defaults a missing heading level to 1', () => {
    const doc = {
      type: 'doc',
      content: [
        { type: 'heading', content: [{ type: 'text', text: 'No level' }] },
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Hello ' },
            { type: 'text', text: 'world' },
            { type: 'hardBreak' },
          ],
        },
        {
          type: 'blockquote',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Quoted' }] }],
        },
      ],
    };
    expect(templatePreviewBlocks(doc)).toEqual([
      { kind: 'heading', level: 1, text: 'No level' },
      { kind: 'paragraph', level: 1, text: 'Hello world' },
      { kind: 'paragraph', level: 1, text: 'Quoted' },
    ]);
  });

  test('junk input previews as empty', () => {
    for (const junk of [null, undefined, 'text', 42, {}, { type: 'doc' }]) {
      expect(templatePreviewBlocks(junk)).toEqual([]);
    }
  });
});

describe('tiptapBlockTexts', () => {
  test('counts a list item wrapping a paragraph once, not twice', () => {
    expect(tiptapBlockTexts(DOCUMENT_TEMPLATES.report.doc)).toContain('First finding');
    const texts = tiptapBlockTexts(DOCUMENT_TEMPLATES.report.doc);
    expect(texts.filter((text) => text === 'First finding')).toHaveLength(1);
  });

  test('recurses through block containers to their inner blocks', () => {
    const doc = {
      type: 'doc',
      content: [
        {
          type: 'blockquote',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Quoted' }] }],
        },
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: [
                {
                  type: 'tableCell',
                  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Cell' }] }],
                },
              ],
            },
          ],
        },
        { type: 'codeBlock', content: [{ type: 'text', text: 'const x = 1;' }] },
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [
                { type: 'paragraph', content: [{ type: 'text', text: 'Outer' }] },
                {
                  type: 'bulletList',
                  content: [
                    {
                      type: 'listItem',
                      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Inner' }] }],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    };
    expect(tiptapBlockTexts(doc)).toEqual(['Quoted', 'Cell', 'const x = 1;', 'Outer', 'Inner']);
  });

  test('junk input has no blocks', () => {
    for (const junk of [null, undefined, 'text', 42, {}, { type: 'doc', content: [] }]) {
      expect(tiptapBlockTexts(junk)).toEqual([]);
    }
  });
});

describe('tiptapStatistics', () => {
  test('blank template: one word, empty paragraph not counted as a paragraph', () => {
    expect(tiptapStatistics(DOCUMENT_TEMPLATES.blank.doc)).toEqual({
      words: 1,
      characters: 9,
      charactersNoSpaces: 8,
      paragraphs: 1,
      lines: 2,
    });
  });

  test('punctuation-only tokens are not words; unicode letters are', () => {
    const doc = {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'Hello, — světe! 42 …' }] },
        { type: 'paragraph', content: [{ type: 'text', text: '   ' }] },
      ],
    };
    const stats = tiptapStatistics(doc);
    expect(stats.words).toBe(3);
    expect(stats.paragraphs).toBe(1);
    expect(stats.lines).toBe(2);
    expect(stats.charactersNoSpaces).toBe('Hello,—světe!42…'.length);
  });

  test('empty document is all zeroes', () => {
    expect(tiptapStatistics(null)).toEqual({
      words: 0,
      characters: 0,
      charactersNoSpaces: 0,
      paragraphs: 0,
      lines: 0,
    });
  });
});

describe('sourceStatistics', () => {
  test('paragraphs are blank-line-separated chunks, lines are explicit lines', () => {
    expect(sourceStatistics('one two\n\nthree\n')).toEqual({
      words: 3,
      characters: 15,
      charactersNoSpaces: 11,
      paragraphs: 2,
      lines: 4,
    });
  });

  test('whitespace-only blank lines still separate paragraphs', () => {
    const stats = sourceStatistics('alpha\n  \nbeta gamma');
    expect(stats.paragraphs).toBe(2);
    expect(stats.words).toBe(3);
    expect(stats.lines).toBe(3);
  });

  test('empty source is all zeroes', () => {
    expect(sourceStatistics('')).toEqual({
      words: 0,
      characters: 0,
      charactersNoSpaces: 0,
      paragraphs: 0,
      lines: 0,
    });
  });
});
