import { normalizeDocumentDesign } from '@/lib/document/design';
import { normalizeHeaderFooter } from '@/lib/document/header-footer';
import {
  gutterMarginAdjust,
  layoutTypst,
  normalizeColumns,
  normalizeHyphenation,
  normalizeLineNumbers,
} from '@/lib/document/layout';
import type { DocumentStyleSet } from '@/lib/document/style-sets/style-set-types';
import type { DocumentStyle } from '@/lib/document/styles';
import { DEFAULT_PAGE_SETUP, type PageSetup } from '@/lib/document-types';
import { useAppStore } from '@/store/app-store';
import type { RouterInputs } from './trpc';

export { DEFAULT_PAGE_SETUP, type PageSetup } from '@/lib/document-types';

/**
 * Lightweight Document-panel shared types + handoff helpers.
 *
 * Deliberately free of tiptap / pdfjs / monaco imports so other panels
 * (browser, files, omnibar) can `openDocument(...)` without pulling the
 * editors into their bundle. Processing (pdf-lib, extraction, Typst
 * serialization) is server-side; shared contract types live in
 * `@/lib/document-types`.
 *
 * The Document tab replaces/merges the old PDF tab: one editor for every
 * document file type. Per-file tabs are `document:<path>`; legacy
 * `pdf:<path>` ids keep working through the component alias described in
 * /tmp/document-integration.md (both render DocumentFilePanel, and the
 * generic `document` panel also answers the `dockflow:open-pdf` browser
 * handoff).
 */

export type DocumentMode = 'wysiwyg' | 'typst' | 'latex' | 'markdown' | 'pdf';

export const DOCUMENT_PANEL_ID = 'document';
export const DOCUMENT_FILE_PREFIX = 'document:';
export const DOCUMENT_FILE_COMPONENT = 'document-file';
export const LEGACY_PDF_FILE_PREFIX = 'pdf:';
export const LEGACY_PDF_FILE_COMPONENT = 'pdf-file';
export const OPEN_DOCUMENT_EVENT = 'dockflow:open-document';
export const OPEN_PDF_EVENT = 'dockflow:open-pdf';

export function documentPanelId(path: string): string {
  return `${DOCUMENT_FILE_PREFIX}${path}`;
}

export function documentPathFromPanelId(id: string | null | undefined): string | null {
  if (!id) return null;
  if (id.startsWith(DOCUMENT_FILE_PREFIX)) return id.slice(DOCUMENT_FILE_PREFIX.length);
  if (id.startsWith(LEGACY_PDF_FILE_PREFIX)) return id.slice(LEGACY_PDF_FILE_PREFIX.length);
  return null;
}

export const DOCUMENT_EXTENSIONS = [
  'docx',
  'md',
  'markdown',
  'typ',
  'tex',
  'pdf',
  'html',
  'htm',
  'txt',
  'odt',
] as const;

export function documentExtension(pathOrName: string): string {
  const base = pathOrName.split('/').pop() ?? pathOrName;
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : '';
}

export function isDocumentPath(path: string): boolean {
  return (DOCUMENT_EXTENSIONS as readonly string[]).includes(documentExtension(path));
}

/** Mode a file opens in. Binary/office formats land in the WYSIWYG editor
 * (converted through pandoc); source formats open as source. */
export function modeForPath(path: string): DocumentMode {
  switch (documentExtension(path)) {
    case 'pdf':
      return 'pdf';
    case 'typ':
      return 'typst';
    case 'tex':
      return 'latex';
    case 'md':
    case 'markdown':
    case 'txt':
      return 'markdown';
    default:
      return 'wysiwyg'; // docx, odt, html, htm, unknown
  }
}

/** Pandoc format name for a file extension, when one exists. */
export function pandocFormatForExtension(ext: string): PandocInputFormat | null {
  switch (ext) {
    case 'md':
    case 'markdown':
      return 'markdown';
    case 'typ':
      return 'typst';
    case 'tex':
      return 'latex';
    case 'html':
    case 'htm':
      return 'html';
    case 'txt':
      return 'plain';
    case 'docx':
      return 'docx';
    case 'odt':
      return 'odt';
    default:
      return null;
  }
}

export type DocumentSource =
  | { kind: 'path'; path: string }
  | { kind: 'url'; url: string }
  | { kind: 'file'; name: string; data: ArrayBuffer }
  | { kind: 'untitled'; id: string; template?: DocumentTemplateId | undefined };

export function documentSourceTitle(source: DocumentSource): string {
  if (source.kind === 'path') return source.path.split('/').pop() ?? source.path;
  if (source.kind === 'file') return source.name;
  if (source.kind === 'untitled') return 'Untitled document';
  try {
    const base = new URL(source.url).pathname.split('/').pop();
    return base ? decodeURIComponent(base) : source.url;
  } catch {
    return source.url;
  }
}

/** Identity used for the account state row + localStorage mirror.
 * Workspace paths verbatim; URLs hashed (raw URL never stored server-side);
 * uploads/untitled get a stable local id. */
export async function documentFileKey(source: DocumentSource): Promise<string> {
  if (source.kind === 'path') return `path:${source.path}`;
  if (source.kind === 'untitled') return `untitled:${source.id}`;
  const identity =
    source.kind === 'url' ? source.url : `upload:${source.name}:${source.data.byteLength}`;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(identity));
  const hex = [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
  return `url:${hex}`;
}

// ---------------------------------------------------------------------------
// Page setup + comments (persisted in document state settings)
// ---------------------------------------------------------------------------

/**
 * Paper sizes. Ids are Typst `page(paper: …)` names verbatim, so the
 * Typst preamble emits the id unchanged; dimensions drive the editor
 * page shape and the page-setup dialog. The shared contract type
 * (`PageSetup` in document-types) still enumerates only the original
 * four sizes, so the panel works with `DocumentPageSetup` and converts
 * at the wire boundary (`wirePageSetup`) until the contract widens.
 */
export type PaperSizeId =
  'us-letter' | 'a4' | 'a3' | 'a5' | 'us-legal' | 'us-tabloid' | 'us-executive';

export const PAPER_SIZES: Record<
  PaperSizeId,
  { label: string; widthCm: number; heightCm: number }
> = {
  'us-letter': { label: 'Letter', widthCm: 21.59, heightCm: 27.94 },
  a4: { label: 'A4', widthCm: 21, heightCm: 29.7 },
  a3: { label: 'A3', widthCm: 29.7, heightCm: 42 },
  a5: { label: 'A5', widthCm: 14.8, heightCm: 21 },
  'us-legal': { label: 'Legal', widthCm: 21.59, heightCm: 35.56 },
  'us-tabloid': { label: 'Tabloid', widthCm: 27.94, heightCm: 43.18 },
  'us-executive': { label: 'Executive', widthCm: 18.41, heightCm: 26.67 },
};

export interface PageMargins {
  topCm: number;
  bottomCm: number;
  /** Inside margin when `mirroredMargins` is on, left margin otherwise. */
  leftCm: number;
  /** Outside margin when `mirroredMargins` is on, right margin otherwise. */
  rightCm: number;
}

/** Word's margin presets (values converted from inches). */
export type MarginPresetId = 'normal' | 'narrow' | 'moderate' | 'wide' | 'mirrored' | 'office';

export const MARGIN_PRESETS: Record<
  MarginPresetId,
  { label: string; margins: PageMargins; mirrored: boolean }
> = {
  normal: {
    label: 'Normal',
    margins: { topCm: 2.54, bottomCm: 2.54, leftCm: 2.54, rightCm: 2.54 },
    mirrored: false,
  },
  narrow: {
    label: 'Narrow',
    margins: { topCm: 1.27, bottomCm: 1.27, leftCm: 1.27, rightCm: 1.27 },
    mirrored: false,
  },
  moderate: {
    label: 'Moderate',
    margins: { topCm: 2.54, bottomCm: 2.54, leftCm: 1.91, rightCm: 1.91 },
    mirrored: false,
  },
  wide: {
    label: 'Wide',
    margins: { topCm: 2.54, bottomCm: 2.54, leftCm: 5.08, rightCm: 5.08 },
    mirrored: false,
  },
  mirrored: {
    label: 'Mirrored',
    margins: { topCm: 2.54, bottomCm: 2.54, leftCm: 3.18, rightCm: 2.54 },
    mirrored: true,
  },
  office: {
    label: 'Office 2003 default',
    margins: { topCm: 2.54, bottomCm: 2.54, leftCm: 3.18, rightCm: 3.18 },
    mirrored: false,
  },
};

/**
 * Page setup as the panel holds it: the shared contract plus the full
 * paper-size set and per-side margins. `marginCm` stays the uniform
 * fallback (editor page padding, sidebar slider) and is kept in sync
 * as the mean of `margins`; editing it directly resets `margins` to
 * uniform (see DocumentPanel's page-setup handler).
 */
export interface DocumentPageSetup extends Omit<PageSetup, 'paper'> {
  paper: PaperSizeId;
  margins?: PageMargins;
  /** Left/right margins are inside/outside (binding) margins. */
  mirroredMargins?: boolean;
}

export const DEFAULT_DOCUMENT_PAGE_SETUP: DocumentPageSetup = {
  ...DEFAULT_PAGE_SETUP,
  margins: { topCm: 2.5, bottomCm: 2.5, leftCm: 2.5, rightCm: 2.5 },
  mirroredMargins: false,
};

/** Effective per-side margins, deriving uniform margins for old saves. */
export function pageMargins(setup: DocumentPageSetup): PageMargins {
  return (
    setup.margins ?? {
      topCm: setup.marginCm,
      bottomCm: setup.marginCm,
      leftCm: setup.marginCm,
      rightCm: setup.marginCm,
    }
  );
}

/** Page setup with per-side margins applied (uniform fallback resynced). */
export function withPageMargins(
  setup: DocumentPageSetup,
  margins: PageMargins,
  mirrored: boolean,
): DocumentPageSetup {
  const marginCm = (margins.topCm + margins.bottomCm + margins.leftCm + margins.rightCm) / 4;
  return { ...setup, margins, mirroredMargins: mirrored, marginCm };
}

export function applyMarginPreset(
  setup: DocumentPageSetup,
  preset: MarginPresetId,
): DocumentPageSetup {
  const entry = MARGIN_PRESETS[preset];
  return withPageMargins(setup, { ...entry.margins }, entry.mirrored);
}

/** The preset the current margins match exactly, or 'custom'. */
export function marginPresetFor(setup: DocumentPageSetup): MarginPresetId | 'custom' {
  const margins = pageMargins(setup);
  const mirrored = setup.mirroredMargins ?? false;
  for (const [id, preset] of Object.entries(MARGIN_PRESETS) as Array<
    [MarginPresetId, (typeof MARGIN_PRESETS)[MarginPresetId]]
  >) {
    if (preset.mirrored !== mirrored) continue;
    const target = preset.margins;
    if (
      Math.abs(target.topCm - margins.topCm) < 0.005 &&
      Math.abs(target.bottomCm - margins.bottomCm) < 0.005 &&
      Math.abs(target.leftCm - margins.leftCm) < 0.005 &&
      Math.abs(target.rightCm - margins.rightCm) < 0.005
    ) {
      return id;
    }
  }
  return 'custom';
}

function clampedNumber(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

/**
 * Validate a persisted page setup (mirror / account state, possibly
 * from an older build): unknown paper sizes fall back to A4, margins
 * are clamped to a printable range, missing fields take defaults.
 */
export function normalizePageSetup(value: unknown): DocumentPageSetup {
  if (!value || typeof value !== 'object') return DEFAULT_DOCUMENT_PAGE_SETUP;
  const raw = value as Partial<DocumentPageSetup>;
  const marginCm = clampedNumber(raw.marginCm, DEFAULT_PAGE_SETUP.marginCm, 0, 10);
  const rawMargins =
    raw.margins && typeof raw.margins === 'object' ? (raw.margins as Partial<PageMargins>) : null;
  const margins: PageMargins = rawMargins
    ? {
        topCm: clampedNumber(rawMargins.topCm, marginCm, 0, 10),
        bottomCm: clampedNumber(rawMargins.bottomCm, marginCm, 0, 10),
        leftCm: clampedNumber(rawMargins.leftCm, marginCm, 0, 10),
        rightCm: clampedNumber(rawMargins.rightCm, marginCm, 0, 10),
      }
    : { topCm: marginCm, bottomCm: marginCm, leftCm: marginCm, rightCm: marginCm };
  return {
    paper: raw.paper && raw.paper in PAPER_SIZES ? raw.paper : DEFAULT_PAGE_SETUP.paper,
    marginCm,
    margins,
    mirroredMargins: raw.mirroredMargins === true,
    fontFamily:
      typeof raw.fontFamily === 'string' && raw.fontFamily
        ? raw.fontFamily
        : DEFAULT_PAGE_SETUP.fontFamily,
    fontSizePt: clampedNumber(raw.fontSizePt, DEFAULT_PAGE_SETUP.fontSizePt, 6, 72),
    header: typeof raw.header === 'string' ? raw.header : '',
    footer: typeof raw.footer === 'string' ? raw.footer : '',
    pageNumbers: raw.pageNumbers !== false,
    orientation: raw.orientation === 'landscape' ? 'landscape' : 'portrait',
    customPaperCm:
      raw.customPaperCm && typeof raw.customPaperCm === 'object'
        ? {
            widthCm: clampedNumber(raw.customPaperCm.widthCm, 21, 5, 100),
            heightCm: clampedNumber(raw.customPaperCm.heightCm, 29.7, 5, 100),
          }
        : null,
    gutterCm: clampedNumber(raw.gutterCm, 0, 0, 5),
    gutterPosition: raw.gutterPosition === 'top' ? 'top' : 'left',
    columns: normalizeColumns(raw.columns),
    lineNumbers: normalizeLineNumbers(raw.lineNumbers),
    hyphenation: normalizeHyphenation(raw.hyphenation),
    verticalAlign: (['top', 'center', 'justified', 'bottom'] as const).includes(
      raw.verticalAlign as 'top',
    )
      ? raw.verticalAlign
      : 'top',
    headerDistanceCm: clampedNumber(raw.headerDistanceCm, 1.27, 0, 10),
    footerDistanceCm: clampedNumber(raw.footerDistanceCm, 1.27, 0, 10),
    headerFooter: raw.headerFooter
      ? normalizeHeaderFooter(raw.headerFooter, {
          header: typeof raw.header === 'string' ? raw.header : '',
          footer: typeof raw.footer === 'string' ? raw.footer : '',
          pageNumbers: raw.pageNumbers !== false,
        })
      : undefined,
    design: raw.design ? normalizeDocumentDesign(raw.design) : undefined,
  };
}

/**
 * Contract-shaped page setup for server calls: paper sizes outside the
 * contract enum fall back to A4 and per-side margins are dropped. The
 * full setup is restored into the generated Typst preamble by
 * `applyPageSetupToTypstSource`, and persisted in the local mirror.
 */
export function wirePageSetup(setup: DocumentPageSetup): PageSetup {
  const { margins: _margins, mirroredMargins: _mirrored, ...rest } = setup;
  const paper: PageSetup['paper'] =
    setup.paper === 'a4' ||
    setup.paper === 'us-letter' ||
    setup.paper === 'a5' ||
    setup.paper === 'a3'
      ? setup.paper
      : 'a4';
  return { ...rest, paper };
}

function typstCm(value: number): string {
  return `${Number(value.toFixed(3))}cm`;
}

/**
 * Rewrite the `paper:` / `margin:` clauses of the first
 * `#set page(…)` in a generated Typst preamble so the full paper size
 * and per-side (or mirrored inside/outside) margins reach the
 * compiler. Sources whose page setup the server preamble already
 * expresses in full simply get the same values written back.
 */
export function applyPageSetupToTypstSource(source: string, setup: DocumentPageSetup): string {
  const margins = pageMargins(setup);
  const gutter = gutterMarginAdjust(setup);
  const top = margins.topCm + gutter.topCm;
  const left = margins.leftCm + gutter.leftCm;
  const marginClause = setup.mirroredMargins
    ? `margin: (top: ${typstCm(top)}, bottom: ${typstCm(margins.bottomCm)}, inside: ${typstCm(left)}, outside: ${typstCm(margins.rightCm)})`
    : `margin: (top: ${typstCm(top)}, bottom: ${typstCm(margins.bottomCm)}, left: ${typstCm(left)}, right: ${typstCm(margins.rightCm)})`;
  const paper = PAPER_SIZES[setup.paper];
  const { pageClauses, lines } = layoutTypst(setup, paper);
  const marker = '#set page(';
  const at = source.indexOf(marker);
  if (at === -1) return source;
  let depth = 0;
  let end = -1;
  for (let i = at + marker.length - 1; i < source.length; i += 1) {
    if (source[i] === '(') depth += 1;
    else if (source[i] === ')') {
      depth -= 1;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  if (end === -1) return source;
  let clauses = source.slice(at + marker.length, end);
  clauses = clauses.replace(/margin:\s*(\([^)]*\)|[0-9.]+cm)/, marginClause);
  if (setup.customPaperCm) {
    clauses = clauses.replace(/paper:\s*"[^"]*",?\s*/, '');
  } else {
    clauses = clauses.replace(/paper:\s*"[^"]*"/, `paper: "${setup.paper}"`);
  }
  const extra = pageClauses.filter((clause) => !clauses.includes(clause.split(':')[0] ?? ''));
  if (extra.length) clauses = `${clauses.replace(/,?\s*$/, '')}, ${extra.join(', ')}`;
  const rewritten = `${source.slice(0, at)}${marker}${clauses})${source.slice(end + 1)}`;
  if (!lines.length || lines.every((line) => rewritten.includes(line))) return rewritten;
  const firstBreak = rewritten.indexOf('\n');
  return `${rewritten.slice(0, firstBreak)}\n${lines.join('\n')}${rewritten.slice(firstBreak)}`;
}

export interface DocumentComment {
  id: string;
  /** Quoted text the comment is anchored to (re-located on click). */
  quote: string;
  text: string;
  author: string;
  createdAt: string;
  resolved: boolean;
}

export interface DocumentStateData {
  mode: DocumentMode;
  /** Tiptap JSON document (wysiwyg source of truth). */
  doc: unknown | null;
  /** Source text for typst/latex/markdown modes. */
  source: string | null;
  pageSetup: DocumentPageSetup;
  comments: DocumentComment[];
  /** User-defined styles + built-in overrides for this document. */
  styles: DocumentStyle[];
  /** User-saved style sets for this document (§13). */
  styleSets?: DocumentStyleSet[] | undefined;
  /** Active style set id (built-in or user-saved). */
  activeStyleSetId?: string | null | undefined;
  title: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Open handoff (files / browser / omnibar -> Document panel)
// ---------------------------------------------------------------------------

export interface OpenDocumentDetail {
  path?: string | undefined;
  url?: string | undefined;
  template?: DocumentTemplateId | undefined;
}

let pendingSource: { source: DocumentSource; at: number } | null = null;

/**
 * Ask Dockflow to open a document. Dispatches `dockflow:open-document`
 * ({path} | {url} | {template}) for the layout listener (opens/focuses
 * the `document:<path>` tab) and stashes the source so a freshly-mounted
 * generic DocumentPanel can consume it even if it missed the event.
 * The Document panel also listens for the legacy `dockflow:open-pdf`
 * event shape ({path} | {url}).
 */
export function openDocument(source: DocumentSource): void {
  pendingSource = { source, at: Date.now() };
  const detail: OpenDocumentDetail =
    source.kind === 'path'
      ? { path: source.path }
      : source.kind === 'url'
        ? { url: source.url }
        : source.kind === 'untitled'
          ? { template: source.template }
          : {};
  window.dispatchEvent(new CustomEvent<OpenDocumentDetail>(OPEN_DOCUMENT_EVENT, { detail }));
}

export function openDocumentPath(path: string): void {
  openDocument({ kind: 'path', path });
}

export function takePendingDocumentSource(): DocumentSource | null {
  if (!pendingSource || Date.now() - pendingSource.at > 10_000) {
    pendingSource = null;
    return null;
  }
  const { source } = pendingSource;
  pendingSource = null;
  return source;
}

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

// ---------------------------------------------------------------------------
// Document router types (derived from the inferred tRPC router —
// docs/plans/typed-trpc-boundaries.md; call sites use useTRPCClient())
// ---------------------------------------------------------------------------

export type PandocFormat = RouterInputs['document']['convert']['to'];
/** Formats pandoc can read (convert output additionally includes pdf). */
export type PandocInputFormat = RouterInputs['document']['convert']['from'];

export function downloadBytes(bytes: Uint8Array, filename: string, mime: string): void {
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: mime }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function downloadText(text: string, filename: string, mime = 'text/plain'): void {
  downloadBytes(new TextEncoder().encode(text), filename, mime);
}

export const EXPORT_MIME: Record<string, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  odt: 'application/vnd.oasis.opendocument.text',
  md: 'text/markdown',
  tex: 'text/x-tex',
  typ: 'text/plain',
  html: 'text/html',
  txt: 'text/plain',
};

// ---------------------------------------------------------------------------
// Keybinding dispatch (mirrors lib/pdf.ts)
// ---------------------------------------------------------------------------

export type DocumentCommandAction =
  'find' | 'save' | 'export-pdf' | 'cycle-mode' | 'toggle-outline' | 'toggle-comments';

const commandHandlers = new Map<string, (action: DocumentCommandAction) => void>();

export function registerDocumentCommandHandler(
  panelId: string,
  handler: (action: DocumentCommandAction) => void,
): () => void {
  commandHandlers.set(panelId, handler);
  return () => {
    if (commandHandlers.get(panelId) === handler) commandHandlers.delete(panelId);
  };
}

export function runDocumentCommand(action: DocumentCommandAction): boolean {
  const active = useAppStore.getState().activePanelId;
  if (!active) return false;
  const handler = commandHandlers.get(active);
  if (!handler) return false;
  handler(action);
  return true;
}
