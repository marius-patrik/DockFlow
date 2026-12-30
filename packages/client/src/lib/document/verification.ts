function fixture(
  section: number,
  slug: string,
  features: string[],
  body: string,
  expectedText: string[],
): DocumentFixture {
  const title = DOCUMENT_PARITY_SECTIONS[section - 1]?.title ?? `Section ${section}`;
  return {
    id: `s${String(section).padStart(2, '0')}-${slug}`,
    section,
    title,
    features,
    source: `# ${title} fixture\n\n${body}\n`,
    expectedText,
  };
}

export const DOCUMENT_PARITY_SECTIONS = [
  { section: 1, title: 'File / Backstage' },
  { section: 2, title: 'Home' },
  { section: 3, title: 'Insert' },
  { section: 4, title: 'Draw' },
  { section: 5, title: 'Design' },
  { section: 6, title: 'Layout' },
  { section: 7, title: 'References' },
  { section: 8, title: 'Mailings' },
  { section: 9, title: 'Review' },
  { section: 10, title: 'View' },
  { section: 11, title: 'Fields' },
  { section: 12, title: 'Sections, Headers & Footers' },
  { section: 13, title: 'Styles & Style Sets' },
  { section: 14, title: 'Tables' },
  { section: 15, title: 'Lists & Multilevel' },
  { section: 16, title: 'Equations' },
  { section: 17, title: 'Accessibility' },
  { section: 18, title: 'Printing' },
  { section: 19, title: 'Keyboard Shortcuts' },
  { section: 20, title: 'Macros / VBA Status' },
  { section: 21, title: 'Collaboration / Co-authoring' },
  { section: 22, title: 'File Formats & Round-Trip Fidelity' },
  { section: 23, title: 'Core Editing Engine & Document Model' },
  { section: 24, title: 'Verification' },
] as const;

export interface DocumentFixture {
  id: string;
  section: number;
  title: string;
  features: string[];
  /** Markdown source exercising the section; converted to docx by the harness. */
  source: string;
  /** Text markers that must survive docx -> Dockflow -> docx. */
  expectedText: string[];
}

/** One deterministic fixture per parity section §1–§24. */
export const FIXTURE_CORPUS: DocumentFixture[] = [
  fixture(
    1,
    'backstage',
    ['new', 'open', 'save-as', 'properties'],
    'Backstage document properties and recent files.',
    ['Backstage document properties'],
  ),
  fixture(
    2,
    'home',
    ['font', 'paragraph', 'styles'],
    'Home **bold**, *italic*, ~~strike~~ and `code` runs.',
    ['bold', 'italic', 'strike'],
  ),
  fixture(
    3,
    'insert',
    ['table', 'link', 'page-break'],
    'Insert a [link](https://example.com) and a table.\n\n| A | B |\n|---|---|\n| 1 | 2 |',
    ['link', 'A', '2'],
  ),
  fixture(4, 'draw', ['ink', 'shapes'], 'Draw ink strokes and shapes over this paragraph.', [
    'ink strokes',
  ]),
  fixture(
    5,
    'design',
    ['themes', 'page-colour'],
    'Design theme colours, fonts and page background.',
    ['theme colours'],
  ),
  fixture(
    6,
    'layout',
    ['margins', 'columns', 'orientation'],
    'Layout margins, columns and landscape orientation.',
    ['landscape orientation'],
  ),
  fixture(
    7,
    'references',
    ['toc', 'footnotes', 'citations'],
    'References table of contents, footnotes and citations.',
    ['table of contents'],
  ),
  fixture(
    8,
    'mailings',
    ['mail-merge', 'envelopes'],
    'Mailings merge fields for envelopes and labels.',
    ['merge fields'],
  ),
  fixture(
    9,
    'review',
    ['track-changes', 'comments', 'proofing'],
    'Review tracked changes, comments and proofing.',
    ['tracked changes'],
  ),
  fixture(
    10,
    'view',
    ['zoom', 'rulers', 'gridlines'],
    'View zoom, rulers, gridlines and navigation pane.',
    ['navigation pane'],
  ),
  fixture(
    11,
    'fields',
    ['page-number', 'date', 'toc-field'],
    'Fields for page numbers, dates and cross-references.',
    ['page numbers'],
  ),
  fixture(
    12,
    'sections',
    ['headers', 'footers', 'section-breaks'],
    'Sections with different first-page headers and footers.',
    ['first-page headers'],
  ),
  fixture(
    13,
    'styles',
    ['style-sets', 'linked-styles'],
    'Styles and style sets with linked character styles.',
    ['style sets'],
  ),
  fixture(
    14,
    'tables',
    ['formulas', 'banded-rows', 'repeat-header'],
    'Tables with formulas and repeating header rows.\n\n| Item | Qty |\n|---|---|\n| Pens | 3 |',
    ['repeating header', 'Pens'],
  ),
  fixture(
    15,
    'lists',
    ['multilevel', 'numbering'],
    'Lists:\n\n1. First\n2. Second\n   - Nested bullet',
    ['First', 'Nested bullet'],
  ),
  fixture(16, 'equations', ['omml', 'latex'], 'Equations inline $E = mc^2$ and display math.', [
    'Equations inline',
  ]),
  fixture(
    17,
    'accessibility',
    ['alt-text', 'heading-order'],
    'Accessibility alt text and heading order checks.',
    ['alt text'],
  ),
  fixture(
    18,
    'printing',
    ['page-range', 'duplex', 'booklet'],
    'Printing page ranges, duplex and booklet imposition.',
    ['booklet imposition'],
  ),
  fixture(
    19,
    'shortcuts',
    ['custom-assignments', 'conflicts'],
    'Keyboard shortcuts with custom assignments and conflicts.',
    ['custom assignments'],
  ),
  fixture(
    20,
    'macros',
    ['recorder', 'trust-center'],
    'Macros recorder, organizer and Trust Center settings.',
    ['Trust Center'],
  ),
  fixture(
    21,
    'collaboration',
    ['presence', 'locks', 'share'],
    'Collaboration presence, paragraph locks and share permissions.',
    ['paragraph locks'],
  ),
  fixture(
    22,
    'formats',
    ['docx', 'odt', 'encodings'],
    'File formats docx, odt, rtf and text encodings.',
    ['text encodings'],
  ),
  fixture(
    23,
    'core-editing',
    ['autoformat', 'smart-tags', 'bidi'],
    'Core editing AutoFormat, smart tags and bidirectional caret.',
    ['bidirectional caret'],
  ),
  fixture(
    24,
    'verification',
    ['fixtures', 'round-trip', 'visual-diff'],
    'Verification fixture corpus, round-trip diff and visual diff.',
    ['round-trip diff'],
  ),
];

export interface FixtureCoverage {
  totalSections: number;
  coveredSections: number[];
  missingSections: number[];
  duplicateSections: number[];
  fixtureCount: number;
  complete: boolean;
}

export const VOLATILE_ATTRIBUTES = /^(w:rsid\w*|w14:paraId|w14:textId|w:docId)$/;

export interface XmlPartDiff {
  part: string;
  status: 'added' | 'removed' | 'changed' | 'unchanged';
  elementDelta: Record<string, number>;
  textAdded: string[];
  textRemoved: string[];
}

export interface XmlPartsDiff {
  identical: boolean;
  /** 1 = identical, 0 = nothing in common (unchanged parts / total parts). */
  similarity: number;
  parts: XmlPartDiff[];
  changedParts: string[];
}

export interface PageImage {
  width: number;
  height: number;
  /** RGBA pixels, width * height * 4 bytes. */
  rgba: Uint8Array | number[];
}

export interface PageImageDiff {
  sameDimensions: boolean;
  totalPixels: number;
  differingPixels: number;
  differingRatio: number;
  meanAbsoluteError: number;
  pass: boolean;
}

export interface PageSetDiff {
  pageCountA: number;
  pageCountB: number;
  samePageCount: boolean;
  pages: PageImageDiff[];
  pass: boolean;
}

export const NAMED_VERIFICATION =
  /(unit[- ]test|fixture|manual|verified|verification|smoke|headless|screenshot|parity \d|§\d+ .*slice|\d{4}-\d{2}-\d{2})/i;

export interface ChecklistAudit {
  checked: number;
  open: number;
  /** Checked boxes carrying no named verification (fixture/test/manual date). */
  unnamed: string[];
  pass: boolean;
}

export type RegressionSuite =
  'document-unit' | 'document-smoke' | 'document-verification' | 'typecheck' | 'lint';
