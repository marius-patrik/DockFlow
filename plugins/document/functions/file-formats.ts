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

export const OOXML_DOC = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export const OOXML_MACRO = 'application/vnd.ms-word.document.macroEnabled.12';

export const OOXML_TEMPLATE =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.template';

export const OOXML_MACRO_TEMPLATE = 'application/vnd.ms-word.template.macroEnabled.12';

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
    read: 'partial',
    write: 'none',
    engine: 'native',
    binary: false,
    macroCapable: false,
    template: false,
    note: 'Custom XML data parts are inventoried on open; Flat OPC write pending.',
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
export const FIDELITY_DEVIATIONS: Record<
  string,
  Partial<Record<FidelityFeature, FidelityOutcome>>
> = {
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

export type TextEncoding = 'utf-8' | 'utf-16le' | 'utf-16be' | 'windows-1252';

export interface SaveAsPlan {
  filename: string;
  formatId: string;
  mime: string;
  report: CompatibilityReport;
  /** e.g. saving a macro document as .docx strips macros: confirm first. */
  blockedReason: string | null;
}

/** Word paste-special preference order; first available wins. */
export const CLIPBOARD_FORMAT_PREFERENCE = [
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/rtf',
  'text/html',
  'image/png',
  'text/plain',
] as const;

/** Image compression choice on save (Word: compress pictures / DPI target). */
export const IMAGE_DPI_TARGETS = [96, 150, 220, 330] as const;

export const FILE_FORMATS_STATUS =
  'Formats registry + sniffing + compatibility checker live; conversion runs server-side (pandoc/Typst). Legacy .doc/.wpd/.wps, MHTML and XPS are documented gaps, never faked.';
export { checkCompatibility } from './check-compatibility';
export { formatById } from './format-by-id';
export { scanDocumentFeatures } from './scan-document-features';
