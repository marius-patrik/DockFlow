/** Migration barrel: implementation lives in ./tiptap-typst/, one function per file. */
/**
 * WYSIWYG (Tiptap JSON) <-> Typst conversion, written for the node/mark
 * set the Document editor produces. No tiptap imports: operates on the
 * plain JSON document; runs on the server behind the
 * `document.typst.*` tRPC procedures (docs/plans/server-processing-phase-1.md).
 *
 * Supported nodes: doc, paragraph, heading (1-6), blockquote, bulletList,
 * orderedList, taskList/taskItem, listItem, codeBlock, horizontalRule,
 * hardBreak, image, table/tableRow/tableHeader/tableCell, text.
 * Supported marks: bold, italic, underline, strike, doubleStrike, code,
 * link, highlight, subscript, superscript, textColour, allCaps,
 * smallCaps, hiddenText, characterFormat (font family/size, underline
 * style/colour, advanced, OpenType features, run language, enclose
 * characters, phonetic guide, fit text), paragraph styles (`styleId`
 * attr) and character styles (`characterStyle` mark), which serialise
 * as named `#dockflow-style-<id>` functions defined once per document.
 * Text alignment (paragraph/heading `textAlign` attr) maps to
 * `#align(center|right)[…]` / `#par(justify: true)[…]`. Cover page
 * blocks (`coverField`/`coverTemplate` attrs, Insert > Pages) ride a
 * `// dockflow-cover: <template>/<field>` marker comment per block;
 * cover spacers serialise as `#v(…)`, the accent rule as a coloured
 * `#line`, and an empty page-break-before paragraph (blank page /
 * page break) as `#pagebreak()`.
 *
 * Unsupported nodes/marks are dropped with their text kept where possible
 * (see `unsupported` in the result). The reverse parser understands the
 * subset this serializer emits plus common hand-written Typst (headings,
 * emphasis, lists, links, tables, images, quotes, raw blocks); anything
 * else degrades to a plain paragraph of the raw line — full Typst is a
 * programming language and is NOT parsed. For arbitrary documents the
 * server pandoc typst reader/writer is the fallback path.
 */

export type { TiptapNode } from '../lib/document-types';
export { escapeTypst } from './tiptap-typst/escape-typst';
export { parseTypstInlines } from './tiptap-typst/parse-typst-inlines';
export { type TypstSerializeResult, tiptapToTypst } from './tiptap-typst/tiptap-to-typst';
export { typstPreamble } from './tiptap-typst/typst-preamble';
export { typstToTiptap } from './tiptap-typst/typst-to-tiptap';
export { withTypstPreamble } from './tiptap-typst/with-typst-preamble';
