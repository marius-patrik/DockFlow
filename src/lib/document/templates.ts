/**
 * Document templates + word-count statistics (perf budget:
 * scripts/perf-budget.ts). Split out of `@/lib/document` so the shell
 * chunk — which imports document ids/path helpers eagerly via the
 * layout engine, panel registry and app store — does not carry the
 * template gallery documents. Only the lazy Document panel imports
 * this module; `@/lib/document` references `DocumentTemplateId`
 * type-only.
 */

// ---------------------------------------------------------------------------
// Templates (Tiptap JSON; converted to other modes on demand)
// ---------------------------------------------------------------------------

export type DocumentTemplateId =
  'blank' | 'report' | 'letter' | 'resume' | 'meetingNotes' | 'proposal' | 'essay';

/** Template gallery categories, in gallery order. */
export type DocumentTemplateCategory =
  'General' | 'Business' | 'Correspondence' | 'Career' | 'Education';

function p(text = ''): unknown {
  return text ? { type: 'paragraph', content: [{ type: 'text', text }] } : { type: 'paragraph' };
}
function h(level: number, text: string): unknown {
  return { type: 'heading', attrs: { level }, content: [{ type: 'text', text }] };
}
function li(text: string): unknown {
  return { type: 'listItem', content: [p(text)] };
}

export const DOCUMENT_TEMPLATES: Record<
  DocumentTemplateId,
  { label: string; description: string; category: DocumentTemplateCategory; doc: unknown }
> = {
  blank: {
    label: 'Blank document',
    description: 'An empty page.',
    category: 'General',
    doc: { type: 'doc', content: [h(1, 'Untitled'), p()] },
  },
  report: {
    label: 'Report',
    description: 'Title, summary, sections and conclusions.',
    category: 'Business',
    doc: {
      type: 'doc',
      content: [
        h(1, 'Report title'),
        p('Author · Date'),
        h(2, 'Executive summary'),
        p('Summarise the findings in a few sentences.'),
        h(2, 'Background'),
        p('Context, goals and scope.'),
        h(2, 'Findings'),
        { type: 'bulletList', content: [li('First finding'), li('Second finding')] },
        h(2, 'Recommendations'),
        { type: 'orderedList', content: [li('First step'), li('Second step')] },
        h(2, 'Conclusion'),
        p('Wrap up and next steps.'),
      ],
    },
  },
  letter: {
    label: 'Letter',
    description: 'Sender, recipient, greeting and sign-off.',
    category: 'Correspondence',
    doc: {
      type: 'doc',
      content: [
        p('Your name'),
        p('Your address'),
        p('Date'),
        p('Recipient name'),
        p('Recipient address'),
        h(2, 'Subject'),
        p('Dear …'),
        p('Write your letter here.'),
        p('Kind regards,'),
        p('Your name'),
      ],
    },
  },
  resume: {
    label: 'Resume',
    description: 'Experience, education and skills.',
    category: 'Career',
    doc: {
      type: 'doc',
      content: [
        h(1, 'Your name'),
        p('Role · email · phone · location'),
        h(2, 'Summary'),
        p('Two or three sentences about your experience and strengths.'),
        h(2, 'Experience'),
        h(3, 'Job title — Company (2023–present)'),
        { type: 'bulletList', content: [li('Achievement'), li('Achievement')] },
        h(2, 'Education'),
        h(3, 'Degree — School (year)'),
        h(2, 'Skills'),
        { type: 'bulletList', content: [li('Skill'), li('Skill')] },
      ],
    },
  },
  meetingNotes: {
    label: 'Meeting notes',
    description: 'Attendees, agenda, decisions and action items.',
    category: 'Business',
    doc: {
      type: 'doc',
      content: [
        h(1, 'Meeting notes'),
        p('Date · Attendees'),
        h(2, 'Agenda'),
        { type: 'orderedList', content: [li('First topic'), li('Second topic')] },
        h(2, 'Decisions'),
        { type: 'bulletList', content: [li('Decision')] },
        h(2, 'Action items'),
        { type: 'bulletList', content: [li('Owner — task — due date')] },
      ],
    },
  },
  proposal: {
    label: 'Proposal',
    description: 'Problem, proposed solution, timeline and budget.',
    category: 'Business',
    doc: {
      type: 'doc',
      content: [
        h(1, 'Proposal title'),
        p('Prepared for · Prepared by · Date'),
        h(2, 'Problem'),
        p('Describe the problem this proposal solves.'),
        h(2, 'Proposed solution'),
        p('Outline the approach and deliverables.'),
        h(2, 'Timeline'),
        { type: 'orderedList', content: [li('Phase one'), li('Phase two')] },
        h(2, 'Budget'),
        p('Costs and payment terms.'),
      ],
    },
  },
  essay: {
    label: 'Essay',
    description: 'Introduction, body paragraphs and conclusion.',
    category: 'Education',
    doc: {
      type: 'doc',
      content: [
        h(1, 'Essay title'),
        p('Author · Course · Date'),
        h(2, 'Introduction'),
        p('State the thesis and preview the argument.'),
        h(2, 'Body'),
        p('Develop the argument with evidence.'),
        p('Address counterarguments.'),
        h(2, 'Conclusion'),
        p('Restate the thesis and its significance.'),
        h(2, 'References'),
        p('Author, A. (Year). Title. Publisher.'),
      ],
    },
  },
};

/** One rendered line of a template gallery preview thumbnail. */
export interface TemplatePreviewBlock {
  kind: 'heading' | 'paragraph' | 'listItem';
  level: number;
  text: string;
}

interface PreviewNode {
  type?: string | undefined;
  attrs?: { level?: number | undefined };
  content?: PreviewNode[];
  text?: string | undefined;
}

function previewNodeText(node: PreviewNode): string {
  if (node.type === 'text') return node.text ?? '';
  return (node.content ?? []).map(previewNodeText).join('');
}

/**
 * Flatten a template's Tiptap JSON into preview lines for the gallery
 * thumbnail: headings, paragraphs and list items in document order.
 */
export function templatePreviewBlocks(doc: unknown, limit = 14): TemplatePreviewBlock[] {
  const blocks: TemplatePreviewBlock[] = [];
  const walk = (node: PreviewNode) => {
    if (blocks.length >= limit) return;
    if (node.type === 'heading' || node.type === 'paragraph' || node.type === 'listItem') {
      blocks.push({
        kind: node.type,
        level: node.attrs?.level ?? 1,
        text: previewNodeText(node),
      });
      return;
    }
    for (const child of node.content ?? []) walk(child);
  };
  if (doc && typeof doc === 'object') walk(doc as PreviewNode);
  return blocks;
}

// ---------------------------------------------------------------------------
// Word count / document statistics
// ---------------------------------------------------------------------------

export interface DocumentStatistics {
  words: number;
  /** Characters including spaces (block separators count as one space). */
  characters: number;
  charactersNoSpaces: number;
  paragraphs: number;
  /** Explicit lines: text lines / blocks, before page wrapping. */
  lines: number;
}

const BLOCK_NODE_TYPES = new Set([
  'paragraph',
  'heading',
  'listItem',
  'codeBlock',
  'blockquote',
  'tableCell',
  'tableHeader',
]);

/** Block texts of a Tiptap JSON document, one entry per block. */
export function tiptapBlockTexts(doc: unknown): string[] {
  const blocks: string[] = [];
  const walk = (node: PreviewNode) => {
    if (node.type && BLOCK_NODE_TYPES.has(node.type)) {
      // A list item wraps a paragraph; count the item once, not both.
      const hasBlockChild = (node.content ?? []).some(
        (child) => child.type && BLOCK_NODE_TYPES.has(child.type),
      );
      if (!hasBlockChild) {
        blocks.push(previewNodeText(node));
        return;
      }
    }
    for (const child of node.content ?? []) walk(child);
  };
  if (doc && typeof doc === 'object') walk(doc as PreviewNode);
  return blocks;
}

function statisticsForBlocks(blocks: string[]): DocumentStatistics {
  const text = blocks.join('\n');
  const words = text.split(/\s+/).filter((token) => /[\p{L}\p{N}]/u.test(token)).length;
  return {
    words,
    characters: text.length,
    charactersNoSpaces: text.replace(/\s/g, '').length,
    paragraphs: blocks.filter((block) => block.trim().length > 0).length,
    lines: blocks.length,
  };
}

/** Statistics for the WYSIWYG document (Tiptap JSON). */
export function tiptapStatistics(doc: unknown): DocumentStatistics {
  return statisticsForBlocks(tiptapBlockTexts(doc));
}

/**
 * Statistics for source text (Typst / LaTeX / Markdown): paragraphs are
 * blank-line-separated chunks, lines are explicit text lines.
 */
export function sourceStatistics(source: string): DocumentStatistics {
  const lines = source.length === 0 ? [] : source.split('\n');
  const stats = statisticsForBlocks(lines);
  return {
    ...stats,
    characters: source.length,
    paragraphs: source.split(/\n\s*\n/).filter((chunk) => chunk.trim().length > 0).length,
  };
}
