/**
 * File formats & round-trip fidelity (Word parity §22).
 *
 * One registry for every format Word opens/saves, with honest read/write
 * status against the real server engines (pandoc + Typst in
 * packages/server/src/document-tools.ts, native serializers elsewhere). On top of
 * the registry: content sniffing (magic bytes + OOXML content types, so a
 * renamed .docm is still a .docm), the Word-style compatibility checker
 * (what a target format will flatten or drop, before saving), a fidelity
 * score per target, plain-text encoding detection/conversion, and the
 * clipboard-format preference order. Pure functions; conversion itself
 * stays server-side. Contract: .agents/requirements/document-file-formats.md.
 * Form follows function.
 */

export type FormatSupport = 'full' | 'partial' | 'none';
export type FormatEngine = 'pandoc' | 'typst' | 'native' | 'none';

export interface DocumentFormat {
  id: string;
  label: string;
  extensions: string[];
  mime: string;
  read: FormatSupport;
  write: FormatSupport;
  engine: FormatEngine;
  binary: boolean;
  macroCapable: boolean;
  template: boolean;
  /** Honest status note; empty when support is unremarkable. */
  note: string;
}

const OOXML_DOC = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const OOXML_MACRO = 'application/vnd.ms-word.document.macroEnabled.12';
const OOXML_TEMPLATE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.template';
const OOXML_MACRO_TEMPLATE = 'application/vnd.ms-word.template.macroEnabled.12';

export const DOCUMENT_FORMATS: DocumentFormat[] = [
  {
    id: 'docx',
    label: 'Word document (.docx)',
    extensions: ['docx'],
    mime: OOXML_DOC,
    read: 'partial',
    write: 'partial',
    engine: 'pandoc',
    binary: true,
    macroCapable: false,
    template: false,
    note: 'Transitional OOXML via pandoc; strict OOXML reads, writes transitional. Styles/numbering/fields fidelity is the §22 round-trip programme.',
  },
  {
    id: 'docm',
    label: 'Macro-enabled document (.docm)',
    extensions: ['docm'],
    mime: OOXML_MACRO,
    read: 'partial',
    write: 'none',
    engine: 'pandoc',
    binary: true,
    macroCapable: true,
    template: false,
    note: 'VBA parts detected and never stripped silently (§20); macro-preserving write pending.',
  },
  {
    id: 'dotx',
    label: 'Word template (.dotx)',
    extensions: ['dotx'],
    mime: OOXML_TEMPLATE,
    read: 'partial',
    write: 'none',
    engine: 'pandoc',
    binary: true,
    macroCapable: false,
    template: true,
    note: 'Reads as a document; attach-template / update-styles-from-template pending.',
  },
  {
    id: 'dotm',
    label: 'Macro-enabled template (.dotm)',
    extensions: ['dotm'],
    mime: OOXML_MACRO_TEMPLATE,
    read: 'partial',
    write: 'none',
    engine: 'pandoc',
    binary: true,
    macroCapable: true,
    template: true,
    note: 'Recognised with VBA preservation plan (§20); template write pending.',
  },
  {
    id: 'doc',
    label: 'Word 97-2003 document (.doc)',
    extensions: ['doc'],
    mime: 'application/msword',
    read: 'none',
    write: 'none',
    engine: 'none',
    binary: true,
    macroCapable: true,
    template: false,
    note: 'Legacy binary OLE format: documented gap, no reader yet. Convert in Word/LibreOffice to .docx first.',
  },
  {
    id: 'odt',
    label: 'OpenDocument text (.odt)',
    extensions: ['odt'],
    mime: 'application/vnd.oasis.opendocument.text',
    read: 'partial',
    write: 'partial',
    engine: 'pandoc',
    binary: true,
    macroCapable: false,
    template: false,
    note: 'Via pandoc; tracked changes/comments fidelity partial.',
  },
  {
    id: 'rtf',
    label: 'Rich Text Format (.rtf)',
    extensions: ['rtf'],
    mime: 'application/rtf',
    read: 'none',
    write: 'partial',
    engine: 'pandoc',
    binary: false,
    macroCapable: false,
    template: false,
    note: 'Pandoc writes RTF but cannot read it; RTF import is a documented gap (clipboard RTF paste is separate).',
  },
  {
    id: 'pdf',
    label: 'PDF (.pdf)',
    extensions: ['pdf'],
    mime: 'application/pdf',
    read: 'partial',
    write: 'partial',
    engine: 'typst',
    binary: true,
    macroCapable: false,
    template: false,
    note: 'Export via Typst compile server-side; tagged-PDF/bookmarks/forms and reflow import partial.',
  },
  {
    id: 'html',
    label: 'Web page (.html)',
    extensions: ['html', 'htm'],
    mime: 'text/html',
    read: 'partial',
    write: 'partial',
    engine: 'pandoc',
    binary: false,
    macroCapable: false,
    template: false,
    note: 'Single-file and filtered HTML via pandoc; web-page-complete (asset folder) pending.',
  },
  {
    id: 'mhtml',
    label: 'Single-file web page (.mhtml)',
    extensions: ['mhtml', 'mht'],
    mime: 'multipart/related',
    read: 'none',
    write: 'none',
    engine: 'none',
    binary: false,
    macroCapable: false,
    template: false,
    note: 'Documented gap: no MHTML reader/writer yet.',
  },
  {
    id: 'txt',
    label: 'Plain text (.txt)',
    extensions: ['txt'],
    mime: 'text/plain',
    read: 'full',
    write: 'full',
    engine: 'native',
    binary: false,
    macroCapable: false,
    template: false,
    note: 'Encoding choice UTF-8/UTF-16/Windows-1252 honoured on read and write.',
  },
  {
    id: 'md',
    label: 'Markdown (.md)',
    extensions: ['md', 'markdown'],
    mime: 'text/markdown',
    read: 'full',
    write: 'partial',
    engine: 'pandoc',
    binary: false,
    macroCapable: false,
    template: false,
    note: 'Dockflow native path; Word-only features flatten (see compatibility checker).',
  },
  {
    id: 'tex',
    label: 'LaTeX (.tex)',
    extensions: ['tex'],
    mime: 'application/x-tex',
    read: 'partial',
    write: 'partial',
    engine: 'pandoc',
    binary: false,
    macroCapable: false,
    template: false,
    note: 'Pandoc server-side, both directions.',
  },
  {
    id: 'typ',
    label: 'Typst (.typ)',
    extensions: ['typ'],
    mime: 'text/x-typst',
    read: 'partial',
    write: 'partial',
    engine: 'native',
    binary: false,
    macroCapable: false,
    template: false,
    note: 'Native Tiptap↔Typst serializer + server compile.',
  },
  {
    id: 'xml',
    label: 'Word XML / custom XML (.xml)',
    extensions: ['xml'],
    mime: 'application/xml',
    read: 'none',
    write: 'none',
    engine: 'native',
    binary: false,
    macroCapable: false,
    template: false,
    note: 'Standalone .xml opens as code in the editor (#1818: advertised = openable); custom XML data parts inside OOXML are inventoried on document open. Flat OPC write pending.',
  },
  {
    id: 'xps',
    label: 'XPS document (.xps)',
    extensions: ['xps', 'oxps'],
    mime: 'application/oxps',
    read: 'none',
    write: 'none',
    engine: 'none',
    binary: true,
    macroCapable: false,
    template: false,
    note: 'Documented gap: export via PDF instead.',
  },
  {
    id: 'wpd',
    label: 'WordPerfect (.wpd)',
    extensions: ['wpd'],
    mime: 'application/vnd.wordperfect',
    read: 'none',
    write: 'none',
    engine: 'none',
    binary: true,
    macroCapable: false,
    template: false,
    note: 'Legacy import: documented gap.',
  },
  {
    id: 'wps',
    label: 'Works document (.wps)',
    extensions: ['wps'],
    mime: 'application/vnd.ms-works',
    read: 'none',
    write: 'none',
    engine: 'none',
    binary: true,
    macroCapable: false,
    template: false,
    note: 'Legacy import: documented gap.',
  },
];

export function formatById(id: string): DocumentFormat | undefined {
  return DOCUMENT_FORMATS.find((format) => format.id === id);
}

export function formatForExtension(filename: string): DocumentFormat | undefined {
  const dot = filename.lastIndexOf('.');
  if (dot < 0) return undefined;
  const ext = filename.slice(dot + 1).toLowerCase();
  return DOCUMENT_FORMATS.find((format) => format.extensions.includes(ext));
}

export function readableFormats(): DocumentFormat[] {
  return DOCUMENT_FORMATS.filter((format) => format.read !== 'none');
}

export function writableFormats(): DocumentFormat[] {
  return DOCUMENT_FORMATS.filter((format) => format.write !== 'none');
}

// ---------------------------------------------------------------------------
// Content sniffing: trust bytes over the file name.
// ---------------------------------------------------------------------------

function startsWith(bytes: Uint8Array, prefix: number[]): boolean {
  return prefix.every((byte, index) => bytes[index] === byte);
}

function containsAscii(bytes: Uint8Array, needle: string, limit = 65536): boolean {
  const haystack = new TextDecoder('latin1').decode(bytes.subarray(0, limit));
  return haystack.includes(needle);
}

/**
 * Detect the real format from magic bytes / content types. Returns the
 * format id, or null when the bytes say nothing conclusive (caller falls
 * back to the extension). OOXML flavours are told apart by the main-part
 * content type inside the zip, so a .docm renamed .docx is still macro-
 * enabled and the §20 security gate still applies.
 */
export function sniffFormat(bytes: Uint8Array): string | null {
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46])) return 'pdf'; // %PDF
  if (startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0])) return 'doc'; // OLE compound
  if (containsAscii(bytes, '{\\rtf', 16)) return 'rtf';
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) {
    // Zip family: OOXML, ODT, XPS.
    if (containsAscii(bytes, 'application/vnd.oasis.opendocument.text')) return 'odt';
    if (containsAscii(bytes, OOXML_MACRO)) return 'docm';
    if (containsAscii(bytes, OOXML_MACRO_TEMPLATE)) return 'dotm';
    if (containsAscii(bytes, OOXML_TEMPLATE)) return 'dotx';
    if (containsAscii(bytes, OOXML_DOC)) return 'docx';
    if (containsAscii(bytes, 'word/document.xml')) return 'docx';
    if (containsAscii(bytes, 'FixedDocSeq.fdseq')) return 'xps';
    return null;
  }
  const head = new TextDecoder('utf-8', { fatal: false })
    .decode(bytes.subarray(0, 4096))
    .trimStart()
    .toLowerCase();
  if (head.startsWith('<!doctype html') || head.startsWith('<html')) return 'html';
  if (head.startsWith('<?xml')) return 'xml';
  if (head.includes('content-type: multipart/related')) return 'mhtml';
  return null;
}

/** Extension vs bytes disagreement (renamed file), for the open dialog. */
export function formatMismatch(
  filename: string,
  bytes: Uint8Array,
): { byExtension: string | null; byContent: string | null } | null {
  const byExtension = formatForExtension(filename)?.id ?? null;
  const byContent = sniffFormat(bytes);
  if (!byContent || byContent === byExtension) return null;
  return { byExtension, byContent };
}

// ---------------------------------------------------------------------------
// Compatibility checker + fidelity (Word: File > Info > Check Compatibility)
// ---------------------------------------------------------------------------

/** Document features whose survival depends on the target format (§22 list). */
export const FIDELITY_FEATURES = [
  'styles',
  'numbering',
  'fields',
  'trackChanges',
  'comments',
  'sections',
  'embeddedObjects',
  'pictures',
  'shapes',
  'tables',
  'equations',
  'footnotes',
  'citations',
  'contentControls',
  'bookmarks',
  'properties',
  'fonts',
  'pagination',
  'charParaFormatting',
  'compatOptions',
  'proofing',
  'watermarks',
  'mailMerge',
  'protection',
  'signatures',
  'macros',
] as const;
export type FidelityFeature = (typeof FIDELITY_FEATURES)[number];
export type FidelityOutcome = 'preserved' | 'flattened' | 'dropped';

/**
 * What each writable format does to each feature. 'flattened' = visible
 * result survives, structure does not (field → its cached result).
 * Only deviations from 'preserved' are listed.
 */
const FIDELITY_DEVIATIONS: Record<string, Partial<Record<FidelityFeature, FidelityOutcome>>> = {
  docx: { macros: 'dropped', signatures: 'dropped' },
  docm: { signatures: 'dropped' },
  odt: {
    fields: 'flattened',
    contentControls: 'flattened',
    citations: 'flattened',
    compatOptions: 'dropped',
    protection: 'flattened',
    signatures: 'dropped',
    macros: 'dropped',
    mailMerge: 'flattened',
    embeddedObjects: 'flattened',
  },
  rtf: {
    fields: 'flattened',
    contentControls: 'flattened',
    citations: 'flattened',
    compatOptions: 'dropped',
    signatures: 'dropped',
    macros: 'dropped',
    embeddedObjects: 'flattened',
    shapes: 'flattened',
    equations: 'flattened',
    mailMerge: 'flattened',
    proofing: 'flattened',
  },
  pdf: {
    styles: 'flattened',
    numbering: 'flattened',
    fields: 'flattened',
    trackChanges: 'flattened',
    comments: 'flattened',
    sections: 'flattened',
    embeddedObjects: 'flattened',
    shapes: 'flattened',
    tables: 'flattened',
    equations: 'flattened',
    footnotes: 'flattened',
    citations: 'flattened',
    contentControls: 'flattened',
    properties: 'flattened',
    compatOptions: 'dropped',
    proofing: 'dropped',
    mailMerge: 'dropped',
    protection: 'flattened',
    signatures: 'flattened',
    macros: 'dropped',
  },
  html: {
    fields: 'flattened',
    trackChanges: 'dropped',
    comments: 'dropped',
    sections: 'flattened',
    embeddedObjects: 'dropped',
    shapes: 'flattened',
    equations: 'flattened',
    footnotes: 'flattened',
    citations: 'flattened',
    contentControls: 'dropped',
    pagination: 'dropped',
    compatOptions: 'dropped',
    proofing: 'dropped',
    watermarks: 'flattened',
    mailMerge: 'dropped',
    protection: 'dropped',
    signatures: 'dropped',
    macros: 'dropped',
    fonts: 'flattened',
  },
  txt: Object.fromEntries(
    FIDELITY_FEATURES.filter((f) => f !== 'properties').map((f) => [f, 'dropped']),
  ) as Partial<Record<FidelityFeature, FidelityOutcome>>,
  md: {
    styles: 'flattened',
    fields: 'flattened',
    trackChanges: 'dropped',
    comments: 'dropped',
    sections: 'dropped',
    embeddedObjects: 'dropped',
    shapes: 'dropped',
    equations: 'flattened',
    footnotes: 'flattened',
    citations: 'flattened',
    contentControls: 'dropped',
    bookmarks: 'dropped',
    pagination: 'dropped',
    charParaFormatting: 'flattened',
    compatOptions: 'dropped',
    proofing: 'dropped',
    watermarks: 'dropped',
    mailMerge: 'dropped',
    protection: 'dropped',
    signatures: 'dropped',
    macros: 'dropped',
    fonts: 'dropped',
    properties: 'flattened',
  },
  tex: {
    styles: 'flattened',
    fields: 'flattened',
    trackChanges: 'dropped',
    comments: 'dropped',
    sections: 'flattened',
    embeddedObjects: 'dropped',
    shapes: 'flattened',
    contentControls: 'dropped',
    compatOptions: 'dropped',
    proofing: 'dropped',
    watermarks: 'flattened',
    mailMerge: 'dropped',
    protection: 'dropped',
    signatures: 'dropped',
    macros: 'dropped',
    fonts: 'flattened',
    citations: 'flattened',
  },
  typ: {
    fields: 'flattened',
    trackChanges: 'dropped',
    comments: 'dropped',
    embeddedObjects: 'dropped',
    contentControls: 'dropped',
    compatOptions: 'dropped',
    proofing: 'dropped',
    mailMerge: 'dropped',
    protection: 'dropped',
    signatures: 'dropped',
    macros: 'dropped',
    citations: 'flattened',
  },
};

export function fidelityOutcome(formatId: string, feature: FidelityFeature): FidelityOutcome {
  return FIDELITY_DEVIATIONS[formatId]?.[feature] ?? 'preserved';
}

export interface CompatibilityIssue {
  feature: FidelityFeature;
  outcome: Exclude<FidelityOutcome, 'preserved'>;
  /** Word severity: dropped content needs confirmation, flattening warns. */
  severity: 'loss' | 'warning';
}

export interface CompatibilityReport {
  formatId: string;
  writable: boolean;
  issues: CompatibilityIssue[];
  /** 0-100 over the features actually present; 100 when nothing is present. */
  fidelityScore: number;
  requiresConfirmation: boolean;
}

export function checkCompatibility(
  formatId: string,
  presentFeatures: readonly FidelityFeature[],
): CompatibilityReport {
  const format = formatById(formatId);
  const present = [...new Set(presentFeatures)];
  const issues: CompatibilityIssue[] = [];
  let score = 0;
  for (const feature of present) {
    const outcome = fidelityOutcome(formatId, feature);
    if (outcome === 'preserved') score += 1;
    else if (outcome === 'flattened') score += 0.5;
    if (outcome !== 'preserved') {
      issues.push({
        feature,
        outcome,
        severity: outcome === 'dropped' ? 'loss' : 'warning',
      });
    }
  }
  issues.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'loss' ? -1 : 1));
  return {
    formatId,
    writable: format !== undefined && format.write !== 'none',
    issues,
    fidelityScore: present.length === 0 ? 100 : Math.round((score / present.length) * 100),
    requiresConfirmation: issues.some((issue) => issue.severity === 'loss'),
  };
}

/** Scan a Tiptap/ProseMirror JSON tree for fidelity-relevant features. */
export function scanDocumentFeatures(node: unknown): FidelityFeature[] {
  const found = new Set<FidelityFeature>();
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) {
      for (const item of value) visit(item);
      return;
    }
    if (typeof value !== 'object' || value === null) return;
    const record = value as Record<string, unknown>;
    const type = typeof record.type === 'string' ? record.type : '';
    if (type === 'table') found.add('tables');
    if (type === 'image' || type === 'picture') found.add('pictures');
    if (type.includes('equation')) found.add('equations');
    if (type.includes('field')) found.add('fields');
    if (type.includes('footnote') || type.includes('endnote')) found.add('footnotes');
    if (type.includes('comment')) found.add('comments');
    if (type.includes('shape') || type.includes('textbox') || type.includes('drawing'))
      found.add('shapes');
    if (type.includes('chart') || type.includes('smartart') || type.includes('ole'))
      found.add('embeddedObjects');
    if (type.includes('section')) found.add('sections');
    if (type.includes('bookmark')) found.add('bookmarks');
    if (type.includes('citation') || type.includes('bibliography')) found.add('citations');
    if (type.includes('contentControl') || type.includes('formField')) found.add('contentControls');
    if (type === 'heading') found.add('styles');
    if (type === 'bulletList' || type === 'orderedList' || type === 'listItem')
      found.add('numbering');
    const marks = record.marks;
    if (Array.isArray(marks)) {
      for (const mark of marks) {
        const markType = (mark as Record<string, unknown>)?.type;
        if (markType === 'insertion' || markType === 'deletion' || markType === 'trackChange') {
          found.add('trackChanges');
        }
        if (markType === 'link') found.add('bookmarks');
        if (typeof markType === 'string' && markType.length > 0) found.add('charParaFormatting');
      }
    }
    for (const child of Object.values(record)) visit(child);
  };
  visit(node);
  return FIDELITY_FEATURES.filter((feature) => found.has(feature));
}

// ---------------------------------------------------------------------------
// Plain-text encodings (Word: File Conversion dialog on .txt open/save)
// ---------------------------------------------------------------------------

export type TextEncoding = 'utf-8' | 'utf-16le' | 'utf-16be' | 'windows-1252';

export function detectTextEncoding(bytes: Uint8Array): TextEncoding {
  if (startsWith(bytes, [0xef, 0xbb, 0xbf])) return 'utf-8';
  if (startsWith(bytes, [0xff, 0xfe])) return 'utf-16le';
  if (startsWith(bytes, [0xfe, 0xff])) return 'utf-16be';
  // No BOM: NUL pattern betrays UTF-16, invalid UTF-8 betrays a codepage.
  const sample = bytes.subarray(0, 512);
  let nulOdd = 0;
  let nulEven = 0;
  sample.forEach((byte, index) => {
    if (byte === 0) {
      if (index % 2 === 0) nulEven += 1;
      else nulOdd += 1;
    }
  });
  if (nulOdd > 8 && nulEven === 0) return 'utf-16le';
  if (nulEven > 8 && nulOdd === 0) return 'utf-16be';
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return 'utf-8';
  } catch {
    // Fatal UTF-8 decode failed: that failure is the encoding probe's answer.
    return 'windows-1252';
  }
}

export function decodeText(bytes: Uint8Array, encoding?: TextEncoding): string {
  const detected = encoding ?? detectTextEncoding(bytes);
  const label = detected === 'windows-1252' ? 'windows-1252' : detected;
  return new TextDecoder(label).decode(bytes).replace(/^\uFEFF/, '');
}

export function encodeText(text: string, encoding: TextEncoding): Uint8Array {
  if (encoding === 'utf-8') return new TextEncoder().encode(text);
  if (encoding === 'windows-1252') {
    // Lossy by design (Word shows '?' too); smart punctuation maps back.
    const reverse: Record<string, number> = {
      '\u20AC': 0x80,
      '\u201A': 0x82,
      '\u0192': 0x83,
      '\u201E': 0x84,
      '\u2026': 0x85,
      '\u2020': 0x86,
      '\u2021': 0x87,
      '\u02C6': 0x88,
      '\u2030': 0x89,
      '\u0160': 0x8a,
      '\u2039': 0x8b,
      '\u0152': 0x8c,
      '\u017D': 0x8e,
      '\u2018': 0x91,
      '\u2019': 0x92,
      '\u201C': 0x93,
      '\u201D': 0x94,
      '\u2022': 0x95,
      '\u2013': 0x96,
      '\u2014': 0x97,
      '\u02DC': 0x98,
      '\u2122': 0x99,
      '\u0161': 0x9a,
      '\u203A': 0x9b,
      '\u0153': 0x9c,
      '\u017E': 0x9e,
      '\u0178': 0x9f,
    };
    return Uint8Array.from(text, (char) => {
      const code = char.codePointAt(0) ?? 0x3f;
      if (code < 0x100) return code;
      return reverse[char] ?? 0x3f;
    });
  }
  const littleEndian = encoding === 'utf-16le';
  const bytes = new Uint8Array(2 + text.length * 2);
  bytes[0] = littleEndian ? 0xff : 0xfe;
  bytes[1] = littleEndian ? 0xfe : 0xff;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    bytes[2 + index * 2] = littleEndian ? code & 0xff : code >> 8;
    bytes[3 + index * 2] = littleEndian ? code >> 8 : code & 0xff;
  }
  return bytes;
}

// ---------------------------------------------------------------------------
// Save-as plan + clipboard formats
// ---------------------------------------------------------------------------

export interface SaveAsPlan {
  filename: string;
  formatId: string;
  mime: string;
  report: CompatibilityReport;
  /** e.g. saving a macro document as .docx strips macros: confirm first. */
  blockedReason: string | null;
}

export function planSaveAs(
  currentName: string,
  formatId: string,
  presentFeatures: readonly FidelityFeature[],
): SaveAsPlan {
  const format = formatById(formatId);
  const report = checkCompatibility(formatId, presentFeatures);
  const base = currentName.replace(/\.[^.]+$/, '') || 'Untitled';
  const extension = format?.extensions[0] ?? formatId;
  return {
    filename: `${base}.${extension}`,
    formatId,
    mime: format?.mime ?? 'application/octet-stream',
    report,
    blockedReason:
      format === undefined
        ? `Unknown format: ${formatId}`
        : format.write === 'none'
          ? `${format.label} cannot be written yet. ${format.note}`
          : null,
  };
}

/** Word paste-special preference order; first available wins. */
export const CLIPBOARD_FORMAT_PREFERENCE = [
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/rtf',
  'text/html',
  'image/png',
  'text/plain',
] as const;

export function preferredClipboardFormat(available: readonly string[]): string | null {
  const normalised = available.map((type) => type.toLowerCase().split(';')[0]?.trim());
  for (const preferred of CLIPBOARD_FORMAT_PREFERENCE) {
    if (normalised.includes(preferred)) return preferred;
  }
  return null;
}

/** Image compression choice on save (Word: compress pictures / DPI target). */
export const IMAGE_DPI_TARGETS = [96, 150, 220, 330] as const;
export function compressedImageSize(
  widthPx: number,
  heightPx: number,
  fromDpi: number,
  toDpi: number,
): { widthPx: number; heightPx: number } {
  if (fromDpi <= 0 || toDpi <= 0 || toDpi >= fromDpi) return { widthPx, heightPx };
  const scale = toDpi / fromDpi;
  return {
    widthPx: Math.max(1, Math.round(widthPx * scale)),
    heightPx: Math.max(1, Math.round(heightPx * scale)),
  };
}

export const FILE_FORMATS_STATUS =
  'Formats registry + sniffing + compatibility checker live; conversion runs server-side (pandoc/Typst). Legacy .doc/.wpd/.wps, MHTML and XPS are documented gaps, never faked.';
