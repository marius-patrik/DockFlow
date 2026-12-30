import { describe, expect, test } from 'bun:test';
import { classifyHref } from '../../../packages/client/src/lib/document/classify-href';
import { collectBookmarks } from '../../../packages/client/src/lib/document/collect-bookmarks';
import { collectCrossReferenceTargets } from '../../../packages/client/src/lib/document/collect-cross-reference-targets';
import { collectHeadings } from '../../../packages/client/src/lib/document/collect-headings';
import { collectHyperlinks } from '../../../packages/client/src/lib/document/collect-hyperlinks';
import { crossReferenceDisplay } from '../../../packages/client/src/lib/document/cross-reference-display';
import { findAutoLink } from '../../../packages/client/src/lib/document/find-auto-link';
import { isSafeHref } from '../../../packages/client/src/lib/document/is-safe-href';
import { normalizeHyperlink } from '../../../packages/client/src/lib/document/normalize-hyperlink';
import { sortBookmarks } from '../../../packages/client/src/lib/document/sort-bookmarks';
import { suggestBookmarkName } from '../../../packages/client/src/lib/document/suggest-bookmark-name';
import { validateBookmarkName } from '../../../packages/client/src/lib/document/validate-bookmark-name';
import type { TiptapNode } from '../../../packages/client/src/lib/document-types';

const doc: TiptapNode = {
  type: 'doc',
  content: [
    {
      type: 'heading',
      attrs: { level: 1 },
      content: [{ type: 'text', text: 'Úvod do témy' }],
    },
    {
      type: 'paragraph',
      content: [
        { type: 'text', text: 'See ' },
        { type: 'bookmark', attrs: { name: 'intro' } },
        {
          type: 'text',
          text: 'the site',
          marks: [
            {
              type: 'link',
              attrs: { href: 'https://example.com', title: 'Example', target: '_blank' },
            },
          ],
        },
        { type: 'bookmark', attrs: { name: '_hidden1' } },
      ],
    },
    { type: 'image', attrs: { src: 'a.png', alt: 'Diagram' } },
    {
      type: 'table',
      content: [
        {
          type: 'tableRow',
          content: [
            {
              type: 'tableCell',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Name' }] }],
            },
          ],
        },
      ],
    },
    {
      type: 'orderedList',
      attrs: { start: 3 },
      content: [
        {
          type: 'listItem',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Third step' }] }],
        },
        {
          type: 'listItem',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Fourth step' }] }],
        },
      ],
    },
    {
      type: 'heading',
      attrs: { level: 2 },
      content: [{ type: 'text', text: 'Úvod do témy' }],
    },
  ],
};

describe('hyperlink normalisation', () => {
  test('web: bare domain gains https, tooltip/target kept', () => {
    const link = normalizeHyperlink({
      address: 'www.example.com/path',
      tooltip: 'Example site',
      targetFrame: '_blank',
    });
    expect(link.ok).toBe(true);
    expect(link.kind).toBe('web');
    expect(link.href).toBe('https://www.example.com/path');
    expect(link.tooltip).toBe('Example site');
    expect(link.target).toBe('_blank');
    expect(link.displayText).toBe('https://www.example.com/path');
  });

  test('dangerous schemes are refused', () => {
    for (const address of ['javascript:alert(1)', 'data:text/html,x', 'vbscript:x']) {
      expect(normalizeHyperlink({ address }).ok).toBe(false);
      expect(isSafeHref(address)).toBe(false);
    }
    expect(isSafeHref('https://example.com')).toBe(true);
    expect(isSafeHref('#intro')).toBe(true);
    expect(isSafeHref('docs/file.pdf')).toBe(true);
  });

  test('email with subject, display defaults to the address', () => {
    const link = normalizeHyperlink({ address: 'user@example.com', subject: 'Hi there' });
    expect(link.kind).toBe('email');
    expect(link.href).toBe('mailto:user@example.com?subject=Hi%20there');
    expect(link.displayText).toBe('user@example.com');
    expect(normalizeHyperlink({ kind: 'email', address: 'not-an-email' }).ok).toBe(false);
  });

  test('file: windows, posix and relative paths', () => {
    expect(normalizeHyperlink({ kind: 'file', address: 'C:\\Users\\user\\my file.pdf' }).href).toBe(
      'file:///C:/Users/user/my%20file.pdf',
    );
    expect(normalizeHyperlink({ kind: 'file', address: '/home/user/a b.txt' }).href).toBe(
      'file:///home/user/a%20b.txt',
    );
    expect(normalizeHyperlink({ kind: 'file', address: 'docs/my file.pdf' }).href).toBe(
      'docs/my%20file.pdf',
    );
  });

  test('place in document, named frame sanitised, _self is default', () => {
    const link = normalizeHyperlink({
      kind: 'place',
      address: 'intro',
      targetFrame: 'main frame!',
    });
    expect(link.href).toBe('#intro');
    expect(link.target).toBe('mainframe');
    expect(
      normalizeHyperlink({ address: 'https://x.example', targetFrame: '_self' }).target,
    ).toBeNull();
    expect(normalizeHyperlink({ kind: 'place', address: 'two words' }).ok).toBe(false);
  });

  test('classifyHref covers the four kinds', () => {
    expect(classifyHref('#intro')).toBe('place');
    expect(classifyHref('mailto:a@b.example')).toBe('email');
    expect(classifyHref('file:///tmp/x')).toBe('file');
    expect(classifyHref('https://example.com')).toBe('web');
  });

  test('auto-link candidate finds trailing URL/email, trims punctuation', () => {
    const url = findAutoLink('visit www.example.com,');
    expect(url?.href).toBe('https://www.example.com/');
    expect(url?.from).toBe(6);
    const email = findAutoLink('mail user@example.com');
    expect(email?.href).toBe('mailto:user@example.com');
    expect(findAutoLink('just some words')).toBeNull();
  });
});

describe('bookmarks', () => {
  test('Word name rules, hidden prefix, suggestion', () => {
    expect(validateBookmarkName('Intro_1').ok).toBe(true);
    expect(validateBookmarkName('_hidden').ok).toBe(true);
    expect(validateBookmarkName('1st').ok).toBe(false);
    expect(validateBookmarkName('two words').ok).toBe(false);
    expect(validateBookmarkName('x'.repeat(41)).ok).toBe(false);
    expect(suggestBookmarkName('My heading here!')).toBe('My_heading_here');
    expect(suggestBookmarkName('2026 plan')).toBe('_2026_plan');
  });

  test('collect + sort by name and location', () => {
    const bookmarks = collectBookmarks(doc);
    expect(bookmarks.map((b) => b.name)).toEqual(['intro', '_hidden1']);
    expect(bookmarks[1]!.hidden).toBe(true);
    expect(sortBookmarks(bookmarks, 'name').map((b) => b.name)).toEqual(['_hidden1', 'intro']);
    expect(sortBookmarks(bookmarks, 'location').map((b) => b.name)).toEqual(['intro', '_hidden1']);
  });
});

describe('cross-reference targets', () => {
  test('headings slugify with diacritics folded and deduped', () => {
    const headings = collectHeadings(doc);
    expect(headings.map((h) => h.slug)).toEqual(['uvod-do-temy', 'uvod-do-temy-2']);
  });

  test('targets cover heading/bookmark/figure/table/numbered item in order', () => {
    const targets = collectCrossReferenceTargets(doc);
    const byType = (type: string) => targets.filter((t) => t.type === type);
    expect(byType('heading')).toHaveLength(2);
    expect(byType('bookmark').map((t) => t.id)).toEqual(['intro', '_hidden1']);
    expect(byType('figure')[0]!.label).toBe('Figure 1');
    expect(byType('figure')[0]!.text).toBe('Diagram');
    expect(byType('table')[0]!.label).toBe('Table 1');
    expect(byType('numbered-item').map((t) => t.number)).toEqual([3, 4]);
    const orders = targets.map((t) => t.order);
    expect(orders).toEqual([...orders].sort((a, b) => a - b));
  });

  test('display modes incl. relative position', () => {
    const figure = collectCrossReferenceTargets(doc).find((t) => t.type === 'figure');
    if (!figure) throw new Error('figure target missing');
    expect(crossReferenceDisplay(figure, 'full')).toBe('Figure 1 Diagram');
    expect(crossReferenceDisplay(figure, 'label-number')).toBe('Figure 1');
    expect(crossReferenceDisplay(figure, 'text-only')).toBe('Diagram');
    expect(crossReferenceDisplay(figure, 'above-below', figure.order + 10)).toBe('Figure 1 above');
    expect(crossReferenceDisplay(figure, 'above-below', 0)).toBe('Figure 1 below');
  });

  test('hyperlinks extracted with tooltip and target', () => {
    const links = collectHyperlinks(doc);
    expect(links).toHaveLength(1);
    expect(links[0]!.kind).toBe('web');
    expect(links[0]!.tooltip).toBe('Example');
    expect(links[0]!.target).toBe('_blank');
  });
});

describe('typst round-trip', () => {
  test('bookmark, place link, tooltip and heading label survive', async () => {
    const { tiptapToTypst, typstToTiptap } = await import(
      '../../../packages/server/src/tiptap-typst'
    );
    const { source, unsupported } = tiptapToTypst(doc);
    expect(unsupported).toEqual([]);
    expect(source).toContain('= Úvod do témy <uvod-do-temy>');
    expect(source).toContain('#metadata(none) <intro>');
    expect(source).toContain('#link("https://example.com")[/* link-title: Example */the site]');
    const back = typstToTiptap(source).doc;
    expect(collectBookmarks(back).map((b) => b.name)).toContain('intro');
    expect(collectHeadings(back).map((h) => h.slug)).toEqual(['uvod-do-temy', 'uvod-do-temy-2']);
    const links = collectHyperlinks(back);
    expect(links[0]!.href).toBe('https://example.com');
    expect(links[0]!.tooltip).toBe('Example');
  });

  test('place hyperlink serialises to a label link and back', async () => {
    const { tiptapToTypst, typstToTiptap } = await import(
      '../../../packages/server/src/tiptap-typst'
    );
    const placeDoc: TiptapNode = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'jump',
              marks: [{ type: 'link', attrs: { href: '#intro' } }],
            },
          ],
        },
      ],
    };
    const { source } = tiptapToTypst(placeDoc);
    expect(source).toContain('#link(<intro>)[jump]');
    const back = typstToTiptap(source).doc;
    expect(collectHyperlinks(back)[0]!.href).toBe('#intro');
    expect(collectHyperlinks(back)[0]!.kind).toBe('place');
  });
});
