/**
 * §24 Verification: the mechanism behind every flipped parity box.
 * Fixture corpus covering every Document parity section, OOXML
 * round-trip diff (docx part maps, canonicalised so serialisation
 * noise is not a diff), visual page-image diff (server PDF page vs
 * Word PDF page pixels), the named-verification audit over the parity
 * checklist, and regression-suite selection for engine changes.
 * Pure: rendering/conversion callers supply bytes, this decides.
 */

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

/** Prove the corpus covers every parity section exactly once. */
export function fixtureCoverage(corpus: DocumentFixture[] = FIXTURE_CORPUS): FixtureCoverage {
  const counts = new Map<number, number>();
  for (const item of corpus) counts.set(item.section, (counts.get(item.section) ?? 0) + 1);
  const all = DOCUMENT_PARITY_SECTIONS.map((entry) => entry.section);
  const coveredSections = all.filter((section) => (counts.get(section) ?? 0) >= 1);
  const missingSections = all.filter((section) => !counts.has(section));
  const duplicateSections = all.filter((section) => (counts.get(section) ?? 0) > 1);
  return {
    totalSections: all.length,
    coveredSections,
    missingSections,
    duplicateSections,
    fixtureCount: corpus.length,
    complete: missingSections.length === 0 && duplicateSections.length === 0,
  };
}

/** Plain text of a fixture source (Markdown markers stripped). */
export function fixturePlainText(item: DocumentFixture): string {
  return item.source
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*~`$|]/g, '')
    .replace(/^-{3,}$/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Markers from `expectedText` absent from `text` (round-trip loss). */
export function missingMarkers(item: DocumentFixture, text: string): string[] {
  const haystack = text.replace(/\s+/g, ' ');
  return item.expectedText.filter((marker) => !haystack.includes(marker));
}

export const VOLATILE_ATTRIBUTES = /^(w:rsid\w*|w14:paraId|w14:textId|w:docId)$/;

/**
 * Canonicalise an OOXML part for semantic comparison: drop the XML
 * declaration and volatile revision attributes, sort attributes,
 * collapse inter-tag whitespace, normalise self-closing tags.
 */
export function canonicalizeXml(xml: string): string {
  const withoutDeclaration = xml.replace(/^\s*<\?xml[^>]*\?>\s*/, '');
  const tags = withoutDeclaration.replace(/<([^!?][^>]*)>/g, (_match, inner: string) => {
    const selfClosing = /\/\s*$/.test(inner);
    const body = inner.replace(/\/\s*$/, '').trim();
    const nameMatch = body.match(/^(\/?[^\s/>]+)/);
    if (!nameMatch) return `<${inner}>`;
    const name = nameMatch[1]!;
    if (name.startsWith('/')) return `<${name}>`;
    const attrSource = body.slice(name.length);
    const attrs: Array<[string, string]> = [];
    for (const attr of attrSource.matchAll(/([^\s=]+)="([^"]*)"/g)) {
      if (!VOLATILE_ATTRIBUTES.test(attr[1] ?? '')) attrs.push([attr[1] ?? '', attr[2] ?? '']);
    }
    attrs.sort((a, b) => a[0].localeCompare(b[0]));
    const rendered = attrs.map(([key, value]) => ` ${key}="${value}"`).join('');
    return selfClosing ? `<${name}${rendered}/>` : `<${name}${rendered}>`;
  });
  return tags.replace(/>\s+</g, '><').trim();
}

/** Visible text of an XML part (`w:t` runs and other text nodes). */
export function extractXmlText(xml: string): string {
  return xml
    .replace(/<[^>]+>/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Element-name histogram of an XML part. */
export function countXmlElements(xml: string): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const match of xml.matchAll(/<([A-Za-z_][\w:.-]*)(?:\s[^>]*)?\/?>/g)) {
    counts[match[1] ?? ''] = (counts[match[1] ?? ''] ?? 0) + 1;
  }
  return counts;
}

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

function wordDiff(before: string, after: string): { added: string[]; removed: string[] } {
  const beforeWords = new Set(before.split(' ').filter(Boolean));
  const afterWords = new Set(after.split(' ').filter(Boolean));
  return {
    added: [...afterWords].filter((word) => !beforeWords.has(word)).sort(),
    removed: [...beforeWords].filter((word) => !afterWords.has(word)).sort(),
  };
}

/**
 * Round-trip diff harness core: compare two docx part maps
 * (part name -> XML/text) semantically, part by part.
 */
export function diffXmlParts(
  before: Record<string, string>,
  after: Record<string, string>,
): XmlPartsDiff {
  const names = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
  const parts: XmlPartDiff[] = names.map((part) => {
    const beforeXml = before[part];
    const afterXml = after[part];
    if (beforeXml === undefined || afterXml === undefined) {
      return {
        part,
        status: beforeXml === undefined ? 'added' : 'removed',
        elementDelta: {},
        textAdded: afterXml === undefined ? [] : wordDiff('', extractXmlText(afterXml)).added,
        textRemoved: beforeXml === undefined ? [] : wordDiff(extractXmlText(beforeXml), '').removed,
      };
    }
    const canonicalBefore = canonicalizeXml(beforeXml);
    const canonicalAfter = canonicalizeXml(afterXml);
    if (canonicalBefore === canonicalAfter) {
      return { part, status: 'unchanged', elementDelta: {}, textAdded: [], textRemoved: [] };
    }
    const beforeCounts = countXmlElements(canonicalBefore);
    const afterCounts = countXmlElements(canonicalAfter);
    const elementDelta: Record<string, number> = {};
    for (const name of new Set([...Object.keys(beforeCounts), ...Object.keys(afterCounts)])) {
      const delta = (afterCounts[name] ?? 0) - (beforeCounts[name] ?? 0);
      if (delta !== 0) elementDelta[name] = delta;
    }
    const text = wordDiff(extractXmlText(canonicalBefore), extractXmlText(canonicalAfter));
    return {
      part,
      status: 'changed',
      elementDelta,
      textAdded: text.added,
      textRemoved: text.removed,
    };
  });
  const unchanged = parts.filter((part) => part.status === 'unchanged').length;
  return {
    identical: unchanged === parts.length,
    similarity: parts.length === 0 ? 1 : unchanged / parts.length,
    parts,
    changedParts: parts.filter((part) => part.status !== 'unchanged').map((part) => part.part),
  };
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

/**
 * Visual diff core: server PDF page vs Word PDF page pixels.
 * A pixel differs when any channel moves beyond `channelTolerance`
 * (anti-aliasing noise); the page passes when the differing ratio
 * stays within `maxDifferingRatio`.
 */
export function diffPageImages(
  a: PageImage,
  b: PageImage,
  options: { channelTolerance?: number; maxDifferingRatio?: number } = {},
): PageImageDiff {
  const channelTolerance = options.channelTolerance ?? 16;
  const maxDifferingRatio = options.maxDifferingRatio ?? 0.01;
  const sameDimensions = a.width === b.width && a.height === b.height;
  const totalPixels = Math.min(a.width * a.height, b.width * b.height);
  let differingPixels = 0;
  let absoluteError = 0;
  for (let pixel = 0; pixel < totalPixels; pixel += 1) {
    let differs = false;
    for (let channel = 0; channel < 4; channel += 1) {
      const delta = Math.abs(
        (a.rgba[pixel * 4 + channel] ?? 0) - (b.rgba[pixel * 4 + channel] ?? 0),
      );
      absoluteError += delta;
      if (delta > channelTolerance) differs = true;
    }
    if (differs) differingPixels += 1;
  }
  const differingRatio = totalPixels === 0 ? 0 : differingPixels / totalPixels;
  return {
    sameDimensions,
    totalPixels,
    differingPixels,
    differingRatio,
    meanAbsoluteError: totalPixels === 0 ? 0 : absoluteError / (totalPixels * 4),
    pass: sameDimensions && differingRatio <= maxDifferingRatio,
  };
}

export interface PageSetDiff {
  pageCountA: number;
  pageCountB: number;
  samePageCount: boolean;
  pages: PageImageDiff[];
  pass: boolean;
}

/** Visual diff over whole documents: page counts must align, then per-page. */
export function diffPageSets(
  a: PageImage[],
  b: PageImage[],
  options: { channelTolerance?: number; maxDifferingRatio?: number } = {},
): PageSetDiff {
  const pages = a.slice(0, Math.min(a.length, b.length)).map((page, index) => {
    const other = b[index] as PageImage;
    return diffPageImages(page, other, options);
  });
  const samePageCount = a.length === b.length;
  return {
    pageCountA: a.length,
    pageCountB: b.length,
    samePageCount,
    pages,
    pass: samePageCount && pages.every((page) => page.pass),
  };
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

/**
 * Named-verification gate: every checked parity box must name its
 * evidence (fixture, test, manual check with date) on the same line.
 */
export function auditParityChecklist(markdown: string): ChecklistAudit {
  let checked = 0;
  let open = 0;
  const unnamed: string[] = [];
  for (const line of markdown.split('\n')) {
    const match = line.match(/^\s*- \[(x| )\] (.+)$/);
    if (!match) continue;
    if (match[1] === ' ') {
      open += 1;
    } else {
      checked += 1;
      if (!NAMED_VERIFICATION.test(match[2] ?? '')) unnamed.push(match[2]!.trim());
    }
  }
  return { checked, open, unnamed, pass: unnamed.length === 0 };
}

export type RegressionSuite =
  'document-unit' | 'document-smoke' | 'document-verification' | 'typecheck' | 'lint';

/**
 * Regression selection for an engine change: which suites must run.
 * Fail closed — an unrecognised document-engine path selects the full
 * document set rather than skipping.
 */
export function selectRegressionSuites(changedFiles: string[]): RegressionSuite[] {
  const suites = new Set<RegressionSuite>();
  for (const file of changedFiles) {
    if (
      /^plugins\/document\/functions\//.test(file) ||
      file === 'packages/client/src/lib/document.ts'
    ) {
      suites.add('document-unit');
      suites.add('document-verification');
      suites.add('typecheck');
    } else if (/^packages\/server\/src\/(document|pdf|tiptap)/.test(file)) {
      suites.add('document-unit');
      suites.add('document-smoke');
      suites.add('document-verification');
      suites.add('typecheck');
    } else if (
      /^packages\/client\/src\/components\/document\//.test(file) ||
      /^packages\/client\/src\/panels\/Document/.test(file)
    ) {
      suites.add('document-unit');
      suites.add('typecheck');
      suites.add('lint');
    } else if (/^\.dev\/tests\/unit\/document-/.test(file)) {
      suites.add('document-unit');
    } else if (/parity\/document\.md$/.test(file)) {
      suites.add('document-verification');
    } else if (/\.(ts|tsx)$/.test(file)) {
      suites.add('typecheck');
      suites.add('lint');
    }
  }
  if (changedFiles.length > 0 && suites.size === 0) {
    suites.add('document-unit');
    suites.add('document-verification');
  }
  return [...suites].sort();
}
