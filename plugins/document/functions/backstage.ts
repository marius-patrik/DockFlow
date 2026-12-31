export type OpenMode = 'edit' | 'read-only' | 'copy' | 'protected';

export const OPEN_MODES: OpenMode[] = ['edit', 'read-only', 'copy', 'protected'];

export interface RecentDocument {
  id: string;
  title: string;
  path: string;
  openedAt: number;
  pinned: boolean;
}

export interface DocumentProperties {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  comments: string;
  manager: string;
  company: string;
  category: string;
  status: string;
}

export const PROPERTY_FIELDS = [
  'title',
  'author',
  'subject',
  'keywords',
  'comments',
  'manager',
  'company',
  'category',
  'status',
] as const satisfies readonly (keyof DocumentProperties)[];

export type CustomPropertyType = 'text' | 'number' | 'date' | 'yes-no';

export interface CustomProperty {
  name: string;
  type: CustomPropertyType;
  value: string;
}

export const PERSONAL_CUSTOM = /author|manager|company|owner|user|editor/i;

export interface DocumentStatistics {
  words: number;
  characters: number;
  charactersNoSpaces: number;
  lines: number;
  paragraphs: number;
  pages: number;
}

export type InspectionKind =
  'comments' | 'revisions' | 'hidden-text' | 'headers-footers' | 'custom-xml' | 'personal-info';

export interface InspectionFinding {
  kind: InspectionKind;
  count: number;
}

export interface RecoverySnapshot {
  id: string;
  title: string;
  savedAt: number;
  content: string;
}

export interface DocumentVersion {
  id: string;
  label: string;
  createdAt: number;
  content: string;
  wordCount: number;
}

export interface VersionComparison {
  wordsDelta: number;
  addedLines: number;
  removedLines: number;
}

export interface FinalState {
  final: boolean;
  markedAt: number | null;
}

export interface DocumentTemplate {
  id: string;
  title: string;
  category: string;
  custom: boolean;
}

export const BACKSTAGE_TEMPLATES: DocumentTemplate[] = [
  { id: 'blank', title: 'Blank document', category: 'Basic', custom: false },
  { id: 'letter', title: 'Business letter', category: 'Letters', custom: false },
  { id: 'report', title: 'Report', category: 'Reports', custom: false },
  { id: 'resume', title: 'Resume', category: 'Resumes', custom: false },
  { id: 'invoice', title: 'Invoice', category: 'Business', custom: false },
  { id: 'memo', title: 'Memo', category: 'Business', custom: false },
  { id: 'newsletter', title: 'Newsletter', category: 'Newsletters', custom: false },
  { id: 'agenda', title: 'Meeting agenda', category: 'Business', custom: false },
];

/**
 * Starter content a built-in template creates (Word New-from-template).
 * The preview thumbnail renders these exact first lines, so what the
 * gallery shows is what clicking creates. Custom .dotx/.dotm templates
 * store no content here, so they have no starter and cannot be created
 * from the bar yet.
 */
export const TEMPLATE_STARTER_CONTENT: Record<string, string> = {
  blank: '<p></p>',
  letter:
    '<p>Your name</p><p>Your address</p><p>Recipient name</p><p>Dear recipient,</p>' +
    '<p>Write your letter here.</p><p>Kind regards,</p><p>Your name</p>',
  report:
    '<h1>Report title</h1><p>Author</p><h2>Summary</h2><p>Summarise the findings.</p>' +
    '<h2>Details</h2><p>Present the evidence.</p><h2>Conclusion</h2><p>State the outcome.</p>',
  resume:
    '<h1>Your name</h1><p>Role · City · Email</p><h2>Experience</h2>' +
    '<ul><li>Most recent role — achievements</li><li>Previous role — achievements</li></ul>' +
    '<h2>Education</h2><p>School, field, years</p><h2>Skills</h2><p>List your skills.</p>',
  invoice:
    '<h1>Invoice</h1><p>Invoice number · Date · Due date</p><p>Billed to: Client name</p>' +
    '<ul><li>Item — quantity × price</li><li>Item — quantity × price</li></ul>' +
    '<p><strong>Total due</strong></p>',
  memo:
    '<h1>Memo</h1><p>To: Recipients</p><p>From: Your name</p><p>Subject: Topic</p>' +
    '<p>Write the memo here.</p>',
  newsletter:
    '<h1>Newsletter title</h1><p>Issue date</p><h2>Headline story</h2>' +
    '<p>Write the lead story.</p><h2>Updates</h2><ul><li>Update one</li><li>Update two</li></ul>',
  agenda:
    '<h1>Meeting agenda</h1><p>Date · Time · Location</p><h2>Attendees</h2><p>Names</p>' +
    '<h2>Items</h2><ul><li>Item one</li><li>Item two</li><li>Any other business</li></ul>',
};

export type TemplatePreviewSize = 'small' | 'medium' | 'large';

export const TEMPLATE_PREVIEW_SIZES: TemplatePreviewSize[] = ['small', 'medium', 'large'];

export type PdfRangeMode = 'all' | 'current' | 'selection' | 'pages';

export interface PdfExportOptions {
  range: PdfRangeMode;
  pages: string;
  markup: boolean;
  bookmarks: boolean;
  tagged: boolean;
}

export const DEFAULT_PDF_EXPORT: PdfExportOptions = {
  range: 'all',
  pages: '',
  markup: false,
  bookmarks: true,
  tagged: true,
};

export interface TellMeCommand {
  id: string;
  label: string;
  keywords: string;
}

export const TEXT_ENCODINGS = ['utf-8', 'windows-1250', 'iso-8859-2', 'windows-1252'] as const;

export type TextEncoding = (typeof TEXT_ENCODINGS)[number];
export { addDocumentVersion } from './add-document-version';
export { closeDecision } from './close-decision';
export { compareVersions } from './compare-versions';
export { documentStatistics } from './document-statistics';
export { editingAllowed } from './editing-allowed';
export { inspectDocument } from './inspect-document';
export { normalizeDocumentProperties } from './normalize-document-properties';
export { normalizeRecentDocuments } from './normalize-recent-documents';
export { normalizeRecoverySnapshots } from './normalize-recovery-snapshots';
export { normalizeTemplatePreviewSize } from './normalize-template-preview-size';
export { normalizeTextEncoding } from './normalize-text-encoding';
export { pushRecentDocument } from './push-recent-document';
export { recoveryNeeded } from './recovery-needed';
export { registerUserTemplate } from './register-user-template';
export { removeCustomProperty } from './remove-custom-property';
export { removePersonalInformation } from './remove-personal-information';
export { removeRecentDocument } from './remove-recent-document';
export { searchCommands } from './search-commands';
export { searchTemplates } from './search-templates';
export { templateCategories } from './template-categories';
export { templatePreviewLines } from './template-preview-lines';
export { templateStarterContent } from './template-starter-content';
export { toggleMarkFinal } from './toggle-mark-final';
export { togglePinRecent } from './toggle-pin-recent';
export { upsertCustomProperty } from './upsert-custom-property';
export { upsertRecoverySnapshot } from './upsert-recovery-snapshot';
export { validateCustomProperty } from './validate-custom-property';
export { validatePdfExportOptions } from './validate-pdf-export-options';
export { versionById } from './version-by-id';
