import { p } from './templates-p';

function h(level: number, text: string): unknown {
  return { type: 'heading', attrs: { level }, content: [{ type: 'text', text }] };
}

function li(text: string): unknown {
  return { type: 'listItem', content: [p(text)] };
}

export type DocumentTemplateId =
  'blank' | 'report' | 'letter' | 'resume' | 'meetingNotes' | 'proposal' | 'essay';

/** Template gallery categories, in gallery order. */
export type DocumentTemplateCategory =
  'General' | 'Business' | 'Correspondence' | 'Career' | 'Education';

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

export interface PreviewNode {
  type?: string | undefined;
  attrs?: { level?: number | undefined };
  content?: PreviewNode[];
  text?: string | undefined;
}

export interface DocumentStatistics {
  words: number;
  /** Characters including spaces (block separators count as one space). */
  characters: number;
  charactersNoSpaces: number;
  paragraphs: number;
  /** Explicit lines: text lines / blocks, before page wrapping. */
  lines: number;
}

export const BLOCK_NODE_TYPES = new Set([
  'paragraph',
  'heading',
  'listItem',
  'codeBlock',
  'blockquote',
  'tableCell',
  'tableHeader',
]);
export { sourceStatistics } from './source-statistics';
export { templatePreviewBlocks } from './template-preview-blocks';
export { tiptapStatistics } from './tiptap-statistics';
