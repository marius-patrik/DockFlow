import { Node } from '@tiptap/react';
import { normalizeCitationOptions } from '@/lib/document/citation-edit';
import { collectCaptions, collectNotes, normalizeTocOptions } from '@/lib/document/references';
import type { TiptapNode } from '@dockflow/lib/document-types';
import { omitUndefined } from '@dockflow/lib/omit-undefined';
import {
  collectCaptions,
  collectNotes,
  formatCitation,
  normalizeSource,
  normalizeTocOptions,
} from '@dockflow/plugin-document/functions/references';
import type { TiptapNode } from '@/lib/document-types';
} from '../../functions/references';

/**
 * Reference nodes (Word parity §7): TOC, footnote/endnote reference,
 * caption, citation, bibliography, index mark/index, authority
 * mark/table. Entries are derived in the References bar and at
 * Typst export; nodes carry options/records only.
 * Contract: .agents/notes/requirements/document-references.md.
 */

const jsonAttr = (name: string, fallback: unknown) => ({
  default: fallback,
  parseHTML: (element: HTMLElement) => {
    try {
      return JSON.parse(element.getAttribute(`data-${name}`) ?? 'null') ?? fallback;
    } catch {
      return fallback;
    }
  },
  renderHTML: (attributes: Record<string, unknown>) => ({
    [`data-${name}`]: JSON.stringify(attributes[name] ?? fallback),
  }),
});
// Attribute key vs data-* name differ for camelCase attrs
// (suppressAuthor <-> data-suppress-author); renderHTML receives
// node attrs keyed by attribute name.
const textAttr = (key: string, dataName = key) => ({
  default: '',
  parseHTML: (element: HTMLElement) => element.getAttribute(`data-${dataName}`) ?? '',
  renderHTML: (attributes: Record<string, unknown>) => ({
    [`data-${dataName}`]: String(attributes[key] ?? ''),
  }),
});
const _boolAttr = (key: string, dataName = key) => ({
  default: false,
  parseHTML: (element: HTMLElement) => element.getAttribute(`data-${dataName}`) === 'true',
  renderHTML: (attributes: Record<string, unknown>) =>
    attributes[key] ? { [`data-${dataName}`]: 'true' } : {},
});

function blockAtom(
  name: string,
  className: string,
  label: (attrs: Record<string, unknown>) => string,
) {
  return Node.create({
    name,
    group: 'block',
    atom: true,
    selectable: true,
    addAttributes() {
      return { options: jsonAttr('options', {}), source: jsonAttr('source', null) };
    },
    parseHTML() {
      return [{ tag: `div[data-${name}]` }];
    },
    renderHTML({ node, HTMLAttributes }) {
      return [
        'div',
        { ...HTMLAttributes, class: className, [`data-${name}`]: '' },
        label(node.attrs as Record<string, unknown>),
      ];
    },
  });
}

export const DocumentTocNode = blockAtom('documentToc', 'dockflow-toc', (attrs) => {
  const options = normalizeTocOptions(attrs.options);
  return `▤ ${options.title}`;
});
export const DocumentBibliographyNode = blockAtom(
  'documentBibliography',
  'dockflow-bibliography',
  (attrs) => `▤ ${String((attrs.options as { title?: string })?.title ?? 'Bibliography')}`,
);
export const DocumentIndexNode = blockAtom('documentIndex', 'dockflow-index', () => '▤ Index');
export const DocumentAuthoritiesNode = blockAtom(
  'documentAuthorities',
  'dockflow-authorities',
  () => '▤ Table of Authorities',
);

export const DocumentCaptionNode = Node.create({
  name: 'documentCaption',
  group: 'block',
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      label: textAttr('label'),
      text: textAttr('text'),
      position: textAttr('position'),
      numberFormat: textAttr('numberFormat', 'number-format'),
      chapterSeparator: textAttr('chapterSeparator', 'chapter-separator'),
      includeChapter: {
        default: false,
        parseHTML: (el: HTMLElement) => el.getAttribute('data-include-chapter') === 'true',
        renderHTML: (a: Record<string, unknown>) =>
          a.includeChapter ? { 'data-include-chapter': 'true' } : {},
      },
      excludeLabel: {
        default: false,
        parseHTML: (el: HTMLElement) => el.getAttribute('data-exclude-label') === 'true',
        renderHTML: (a: Record<string, unknown>) =>
          a.excludeLabel ? { 'data-exclude-label': 'true' } : {},
      },
    };
  },
  parseHTML() {
    return [{ tag: 'div[data-documentCaption]' }];
  },
  renderHTML({ node, HTMLAttributes }) {
    const caption = collectCaptions({
      type: 'doc',
      content: [{ type: 'documentCaption', attrs: node.attrs } as TiptapNode],
    })[0];
    return [
      'div',
      { ...HTMLAttributes, class: 'dockflow-caption', 'data-documentCaption': '' },
      caption?.display ?? '',
    ];
  },
});

function inlineAtom(
  name: string,
  className: string,
  attrs: () => Record<string, unknown>,
  label: (attrs: Record<string, unknown>) => string,
) {
  return Node.create({
    name,
    group: 'inline',
    inline: true,
    atom: true,
    selectable: true,
    addAttributes: attrs,
    parseHTML() {
      return [{ tag: `span[data-${name}]` }];
    },
    renderHTML({ node, HTMLAttributes }) {
      return [
        'span',
        { ...HTMLAttributes, class: className, [`data-${name}`]: '' },
        label(node.attrs as Record<string, unknown>),
      ];
    },
  });
}

export const FootnoteReferenceNode = inlineAtom(
  'footnoteReference',
  'dockflow-footnote-ref',
  () => ({
    id: textAttr('id'),
    kind: textAttr('kind'),
    text: textAttr('text'),
    customMark: textAttr('customMark', 'custom-mark'),
  }),
  (attrs) => {
    const notes = collectNotes({
      type: 'doc',
      content: [{ type: 'footnoteReference', attrs } as TiptapNode],
    });
    return notes[0]?.mark ?? '1';
  },
);

const boolAttr = (name: string, dataName: string) => ({
  default: false,
  parseHTML: (el: HTMLElement) => el.getAttribute(`data-${dataName}`) === 'true',
  renderHTML: (a: Record<string, unknown>) => (a[name] ? { [`data-${dataName}`]: 'true' } : {}),
});

export const CitationNode = inlineAtom(
  'citation',
  'dockflow-citation',
  () => ({
    source: jsonAttr('source', null),
    pages: textAttr('pages'),
    prefix: textAttr('prefix'),
    suffix: textAttr('suffix'),
    suppressAuthor: boolAttr('suppressAuthor', 'suppress-author'),
    suppressYear: boolAttr('suppressYear', 'suppress-year'),
    suppressTitle: boolAttr('suppressTitle', 'suppress-title'),
    style: textAttr('style'),
  }),
  (attrs) => {
    const options = normalizeCitationOptions(attrs);
    return formatCitation(
      normalizeSource(attrs.source),
      (attrs.style as never) ?? 'apa',
      omitUndefined({
        pages: options.pages || undefined,
        suppressAuthor: options.suppressAuthor || undefined,
        suppressYear: options.suppressYear || undefined,
        suppressTitle: options.suppressTitle || undefined,
        prefix: options.prefix || undefined,
        suffix: options.suffix || undefined,
      }),
    );
  },
);

export const TocEntryMarkNode = inlineAtom(
  'tocEntryMark',
  'dockflow-tc-mark',
  () => ({ text: textAttr('text'), level: { default: 1 } }),
  () => '¶',
);
export const IndexMarkNode = inlineAtom(
  'indexMark',
  'dockflow-index-mark',
  () => ({
    main: textAttr('main'),
    sub: textAttr('sub'),
    crossReference: textAttr('crossReference', 'cross-reference'),
    pageRange: { default: false },
  }),
  () => '⌖',
);
export const AuthorityMarkNode = inlineAtom(
  'authorityMark',
  'dockflow-authority-mark',
  () => ({
    category: textAttr('category'),
    longCitation: textAttr('longCitation', 'long-citation'),
    shortCitation: textAttr('shortCitation', 'short-citation'),
  }),
  () => '§',
);

export const REFERENCE_NODES = [
  DocumentTocNode,
  DocumentBibliographyNode,
  DocumentIndexNode,
  DocumentAuthoritiesNode,
  DocumentCaptionNode,
  FootnoteReferenceNode,
  CitationNode,
  TocEntryMarkNode,
  IndexMarkNode,
  AuthorityMarkNode,
];
