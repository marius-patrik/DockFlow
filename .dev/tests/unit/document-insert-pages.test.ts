import { describe, expect, test } from 'bun:test';
import { applyCoverProperties } from '../../../packages/client/src/lib/document/apply-cover-properties';
import { blankPageBlocks } from '../../../packages/client/src/lib/document/blank-page-blocks';
import { buildCoverPage } from '../../../packages/client/src/lib/document/build-cover-page';
import { coverPageRange } from '../../../packages/client/src/lib/document/cover-page-range';
import { coverPropertiesFromBlocks } from '../../../packages/client/src/lib/document/cover-properties-from-blocks';
import { hasCoverPage } from '../../../packages/client/src/lib/document/has-cover-page';
import { COVER_TEMPLATES } from '../../../packages/client/src/lib/document/insert-pages';
import { normalizeCoverProperties } from '../../../packages/client/src/lib/document/normalize-cover-properties';
import { removeCoverPage } from '../../../packages/client/src/lib/document/remove-cover-page';

const PROPS = {
  title: 'Quarterly Report',
  subtitle: 'Q4 results',
  author: 'Alex',
  date: '27 December 2026',
  company: 'Dockflow',
};

describe('cover properties', () => {
  test('normalize trims, caps and falls back', () => {
    const props = normalizeCoverProperties(
      { title: '  Hi  ', author: 42, subtitle: 'x'.repeat(400) },
      'today',
    );
    expect(props.title).toBe('Hi');
    expect(props.author).toBe('');
    expect(props.subtitle.length).toBe(300);
    expect(props.date).toBe('today');
    expect(normalizeCoverProperties(null, 'today').title).toBe('Document title');
    expect(normalizeCoverProperties('junk', 'today').company).toBe('');
  });
});

describe('cover page build', () => {
  test('every template builds tagged blocks ending in a page break', () => {
    expect(COVER_TEMPLATES.map((template) => buildCoverPage(template.id, PROPS).length)).toEqual([
      8, 8, 6, 8, 8, 7,
    ]);
    for (const template of COVER_TEMPLATES) {
      const blocks = buildCoverPage(template.id, PROPS);
      for (const block of blocks) {
        expect(typeof block.attrs?.coverField).toBe('string');
        expect(block.attrs?.coverTemplate).toBe(template.id);
      }
      const last = blocks[blocks.length - 1]!;
      expect(last.attrs?.pageBreakBefore).toBe(true);
      const title = blocks.find((block) => block.attrs?.coverField === 'title');
      expect(title?.type).toBe('heading');
      expect(title?.content?.[0]?.text?.toLowerCase()).toContain('quarterly report');
    }
  });

  test('unknown template falls back to classic; empty fields omitted', () => {
    const blocks = buildCoverPage('nope', { ...PROPS, subtitle: '', company: '' });
    expect(blocks[0]!.attrs?.coverTemplate).toBe('classic');
    expect(blocks.some((block) => block.attrs?.coverField === 'subtitle')).toBe(false);
    expect(blocks.some((block) => block.attrs?.coverField === 'company')).toBe(false);
  });

  test('report template uppercases the title', () => {
    const blocks = buildCoverPage('report', PROPS);
    const title = blocks.find((block) => block.attrs?.coverField === 'title');
    expect(title?.content?.[0]?.text).toBe('QUARTERLY REPORT');
  });
});

describe('cover range / remove / properties round-trip', () => {
  const body = [
    { type: 'paragraph', content: [{ type: 'text', text: 'Body one' }] },
    { type: 'paragraph', content: [{ type: 'text', text: 'Body two' }] },
  ];

  test('range covers only the leading cover run', () => {
    const cover = buildCoverPage('modern', PROPS);
    const doc = [...cover, ...body];
    expect(hasCoverPage(doc)).toBe(true);
    expect(coverPageRange(doc)).toEqual({ start: 0, end: cover.length });
    expect(hasCoverPage(body)).toBe(false);
    expect(coverPageRange(body)).toBeNull();
  });

  test('remove drops cover and its page-break spacer, body untouched', () => {
    const doc = [...buildCoverPage('classic', PROPS), ...body];
    expect(removeCoverPage(doc)).toEqual(body);
    expect(removeCoverPage(body)).toEqual(body);
    expect(removeCoverPage(buildCoverPage('classic', PROPS))).toEqual([
      { type: 'paragraph', content: [] },
    ]);
  });

  test('properties read back from blocks', () => {
    const doc = [...buildCoverPage('proposal', PROPS), ...body];
    const read = coverPropertiesFromBlocks(doc, 'today');
    expect(read?.templateId).toBe('proposal');
    expect(read?.properties).toEqual(PROPS);
    expect(coverPropertiesFromBlocks(body, 'today')).toBeNull();
  });

  test('apply properties rewrites fields, keeps template and body', () => {
    const doc = [...buildCoverPage('modern', PROPS), ...body];
    const next = applyCoverProperties(doc, { ...PROPS, title: 'New Title', subtitle: '' });
    const read = coverPropertiesFromBlocks(next, 'today');
    expect(read?.templateId).toBe('modern');
    expect(read?.properties.title).toBe('New Title');
    expect(read?.properties.subtitle).toBe('');
    expect(next.slice(-2)).toEqual(body);
    expect(applyCoverProperties(body, PROPS)).toEqual(body);
  });
});

describe('blank page', () => {
  test('two empty page-break-before paragraphs (blank page + resume)', () => {
    expect(blankPageBlocks()).toEqual([
      { type: 'paragraph', attrs: { pageBreakBefore: true }, content: [] },
      { type: 'paragraph', attrs: { pageBreakBefore: true }, content: [] },
    ]);
  });
});

describe('typst round-trip', () => {
  test('cover identity, properties and removal survive serialize/parse', async () => {
    const { tiptapToTypst, typstToTiptap } = await import(
      '../../../packages/server/src/tiptap-typst'
    );
    const body = [
      { type: 'paragraph', content: [{ type: 'text', text: 'Body one' }] },
      { type: 'paragraph', content: [{ type: 'text', text: 'Body two' }] },
    ];
    const doc = { type: 'doc', content: [...buildCoverPage('modern', PROPS), ...body] };
    const { source, unsupported } = tiptapToTypst(doc);
    expect(unsupported).toEqual([]);
    expect(source).toContain('// dockflow-cover: modern/title');
    expect(source).toContain('#pagebreak()');
    const parsed = typstToTiptap(source);
    const blocks = parsed.doc.content ?? [];
    expect(hasCoverPage(blocks as never)).toBe(true);
    const read = coverPropertiesFromBlocks(blocks as never, 'today');
    expect(read?.templateId).toBe('modern');
    expect(read?.properties).toEqual(PROPS);
    const removed = removeCoverPage(blocks as never) as Array<{
      content?: Array<{ text?: string }>;
    }>;
    expect(removed.map((block) => block.content?.[0]?.text)).toContain('Body one');
    // Re-serializing the parsed doc is stable for the cover markers.
    const again = tiptapToTypst(parsed.doc);
    expect(again.source).toContain('// dockflow-cover: modern/title');
    expect(again.source).toContain('// dockflow-cover: modern/rule');
  });

  test('blank page serialises to two page breaks and parses back', async () => {
    const { tiptapToTypst, typstToTiptap } = await import(
      '../../../packages/server/src/tiptap-typst'
    );
    const doc = {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'Before' }] },
        ...blankPageBlocks(),
        { type: 'paragraph', content: [{ type: 'text', text: 'After' }] },
      ],
    };
    const { source } = tiptapToTypst(doc);
    expect(source.match(/#pagebreak\(\)/g)?.length).toBe(2);
    const blocks = typstToTiptap(source).doc.content ?? [];
    const texts = blocks.map((block) => block.content?.[0]?.text ?? '');
    expect(texts).toContain('Before');
    expect(texts).toContain('After');
    const after = blocks.find((block) => block.content?.[0]?.text === 'After');
    expect(after?.attrs?.pageBreakBefore).toBe(true);
    expect(blocks.some((block) => block.attrs?.pageBreakBefore && !block.content?.length)).toBe(
      true,
    );
  });
});
