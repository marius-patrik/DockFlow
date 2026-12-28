/**
 * File / Backstage engine (§1, slice 25): recent documents, open modes
 * (read-only / copy / protected view), AutoRecover snapshots, version
 * history, document properties (standard + typed custom), advanced
 * statistics, Inspect Document, personal-information removal, mark as
 * final, template search/categories, PDF export options, close prompt
 * decision and Tell Me command search. Pure functions; the bar owns
 * localStorage and editor wiring.
 */

export type OpenMode = 'edit' | 'read-only' | 'copy' | 'protected';

export const OPEN_MODES: OpenMode[] = ['edit', 'read-only', 'copy', 'protected'];

/** Word: read-only and Protected View block edits; Open Copy edits the copy. */
export function canEditInMode(mode: OpenMode): boolean {
  return mode === 'edit' || mode === 'copy';
}

export interface RecentDocument {
  id: string;
  title: string;
  path: string;
  openedAt: number;
  pinned: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function normalizeRecentDocuments(value: unknown): RecentDocument[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: RecentDocument[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    const id = typeof item.id === 'string' ? item.id : '';
    const title = typeof item.title === 'string' ? item.title : '';
    if (!id || !title || seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      title,
      path: typeof item.path === 'string' ? item.path : '',
      openedAt: typeof item.openedAt === 'number' ? item.openedAt : 0,
      pinned: item.pinned === true,
    });
  }
  return sortRecentDocuments(out);
}

/** Pinned first (Word Recent pane), then most recently opened. */
export function sortRecentDocuments(list: RecentDocument[]): RecentDocument[] {
  return [...list].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.openedAt - a.openedAt);
}

export function pushRecentDocument(
  list: RecentDocument[],
  entry: Omit<RecentDocument, 'pinned'> & { pinned?: boolean },
  cap = 20,
): RecentDocument[] {
  const existing = list.find((item) => item.id === entry.id);
  const merged: RecentDocument = {
    ...entry,
    pinned: entry.pinned ?? existing?.pinned ?? false,
  };
  return sortRecentDocuments([merged, ...list.filter((item) => item.id !== entry.id)]).slice(
    0,
    Math.max(1, cap),
  );
}

export function togglePinRecent(list: RecentDocument[], id: string): RecentDocument[] {
  return sortRecentDocuments(
    list.map((item) => (item.id === id ? { ...item, pinned: !item.pinned } : item)),
  );
}

export function removeRecentDocument(list: RecentDocument[], id: string): RecentDocument[] {
  return list.filter((item) => item.id !== id);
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

export function emptyDocumentProperties(): DocumentProperties {
  return {
    title: '',
    author: '',
    subject: '',
    keywords: '',
    comments: '',
    manager: '',
    company: '',
    category: '',
    status: '',
  };
}

export function normalizeDocumentProperties(value: unknown): DocumentProperties {
  const out = emptyDocumentProperties();
  if (!isRecord(value)) return out;
  for (const field of PROPERTY_FIELDS) {
    const raw = value[field];
    if (typeof raw === 'string') out[field] = raw;
  }
  return out;
}

export type CustomPropertyType = 'text' | 'number' | 'date' | 'yes-no';

export interface CustomProperty {
  name: string;
  type: CustomPropertyType;
  value: string;
}

export function validateCustomProperty(prop: CustomProperty): string | null {
  if (!prop.name.trim()) return 'name-required';
  if (prop.type === 'number' && prop.value.trim() !== '' && Number.isNaN(Number(prop.value))) {
    return 'not-a-number';
  }
  if (prop.type === 'date' && prop.value.trim() !== '' && Number.isNaN(Date.parse(prop.value))) {
    return 'not-a-date';
  }
  if (prop.type === 'yes-no' && !['yes', 'no', ''].includes(prop.value.trim().toLowerCase())) {
    return 'not-yes-no';
  }
  return null;
}

export function upsertCustomProperty(
  list: CustomProperty[],
  prop: CustomProperty,
): CustomProperty[] {
  const name = prop.name.trim();
  if (!name) return list;
  const next = { ...prop, name };
  const index = list.findIndex((item) => item.name.toLowerCase() === name.toLowerCase());
  if (index === -1) return [...list, next];
  return list.map((item, i) => (i === index ? next : item));
}

export function removeCustomProperty(list: CustomProperty[], name: string): CustomProperty[] {
  return list.filter((item) => item.name.toLowerCase() !== name.toLowerCase());
}

const PERSONAL_CUSTOM = /author|manager|company|owner|user|editor/i;

/**
 * Word "Remove personal information on save": author/manager/company and
 * personal custom properties are stripped; title/subject/keywords stay.
 */
export function removePersonalInformation(
  properties: DocumentProperties,
  custom: CustomProperty[],
): { properties: DocumentProperties; custom: CustomProperty[]; removed: string[] } {
  const removed: string[] = [];
  const next = { ...properties };
  for (const field of ['author', 'manager', 'company'] as const) {
    if (next[field]) removed.push(field);
    next[field] = '';
  }
  const kept = custom.filter((prop) => {
    if (PERSONAL_CUSTOM.test(prop.name)) {
      removed.push(prop.name);
      return false;
    }
    return true;
  });
  return { properties: next, custom: kept, removed };
}

export interface DocumentStatistics {
  words: number;
  characters: number;
  charactersNoSpaces: number;
  lines: number;
  paragraphs: number;
  pages: number;
}

/** Advanced properties statistics; pages estimated at wordsPerPage. */
export function documentStatistics(text: string, wordsPerPage = 500): DocumentStatistics {
  const trimmed = text.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  const paragraphs = trimmed ? trimmed.split(/\n\s*\n|\n/).filter((p) => p.trim()).length : 0;
  return {
    words,
    characters: text.length,
    charactersNoSpaces: text.replace(/\s/g, '').length,
    lines: text ? text.split('\n').length : 0,
    paragraphs,
    pages: Math.max(1, Math.ceil(words / Math.max(1, wordsPerPage))),
  };
}

export type InspectionKind =
  'comments' | 'revisions' | 'hidden-text' | 'headers-footers' | 'custom-xml' | 'personal-info';

export interface InspectionFinding {
  kind: InspectionKind;
  count: number;
}

function walkJson(value: unknown, visit: (node: Record<string, unknown>) => void): void {
  if (Array.isArray(value)) {
    for (const item of value) walkJson(item, visit);
    return;
  }
  if (!isRecord(value)) return;
  visit(value);
  for (const child of Object.values(value)) walkJson(child, visit);
}

/**
 * Inspect Document: comments/revisions, hidden text, headers/footers,
 * custom XML and personal information actually present in this document.
 */
export function inspectDocument(
  docJson: unknown,
  properties: DocumentProperties,
  custom: CustomProperty[],
  headerFooterText = '',
): InspectionFinding[] {
  const counts: Record<InspectionKind, number> = {
    comments: 0,
    revisions: 0,
    'hidden-text': 0,
    'headers-footers': headerFooterText.trim() ? 1 : 0,
    'custom-xml': 0,
    'personal-info': 0,
  };
  walkJson(docJson, (node) => {
    if (node.type === 'comment') counts.comments += 1;
    if (node.type === 'revision') counts.revisions += 1;
    if (node.type === 'customXml' || node.type === 'custom-xml') counts['custom-xml'] += 1;
    if (node.type === 'hidden') counts['hidden-text'] += 1;
    if (isRecord(node.attrs) && node.attrs.hidden === true) counts['hidden-text'] += 1;
  });
  counts['personal-info'] =
    [properties.author, properties.manager, properties.company].filter(Boolean).length +
    custom.filter((prop) => PERSONAL_CUSTOM.test(prop.name)).length;
  return (Object.entries(counts) as [InspectionKind, number][])
    .filter(([, count]) => count > 0)
    .map(([kind, count]) => ({ kind, count }));
}

export interface RecoverySnapshot {
  id: string;
  title: string;
  savedAt: number;
  content: string;
}

export function normalizeRecoverySnapshots(value: unknown): RecoverySnapshot[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(isRecord)
    .filter(
      (item) =>
        typeof item.id === 'string' &&
        typeof item.title === 'string' &&
        typeof item.content === 'string',
    )
    .map((item) => ({
      id: item.id as string,
      title: item.title as string,
      savedAt: typeof item.savedAt === 'number' ? item.savedAt : 0,
      content: item.content as string,
    }))
    .sort((a, b) => b.savedAt - a.savedAt);
}

export function upsertRecoverySnapshot(
  list: RecoverySnapshot[],
  snapshot: RecoverySnapshot,
  cap = 10,
): RecoverySnapshot[] {
  return [snapshot, ...list.filter((item) => item.id !== snapshot.id)]
    .sort((a, b) => b.savedAt - a.savedAt)
    .slice(0, Math.max(1, cap));
}

/** AutoRecover offers restore only when the snapshot is newer than the save. */
export function recoveryNeeded(snapshot: RecoverySnapshot, lastSavedAt: number): boolean {
  return snapshot.savedAt > lastSavedAt && snapshot.content.trim().length > 0;
}

export function pruneRecoverySnapshots(
  list: RecoverySnapshot[],
  now: number,
  maxAgeMs: number,
): RecoverySnapshot[] {
  return list.filter((item) => now - item.savedAt <= maxAgeMs);
}

export interface DocumentVersion {
  id: string;
  label: string;
  createdAt: number;
  content: string;
  wordCount: number;
}

export function addDocumentVersion(
  list: DocumentVersion[],
  version: Omit<DocumentVersion, 'wordCount'>,
  cap = 50,
): DocumentVersion[] {
  const withCount: DocumentVersion = {
    ...version,
    wordCount: documentStatistics(version.content.replace(/<[^>]+>/g, ' ')).words,
  };
  return [withCount, ...list.filter((item) => item.id !== version.id)]
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, Math.max(1, cap));
}

export function versionById(list: DocumentVersion[], id: string): DocumentVersion | null {
  return list.find((item) => item.id === id) ?? null;
}

export interface VersionComparison {
  wordsDelta: number;
  addedLines: number;
  removedLines: number;
}

function textLines(html: string): string[] {
  return html
    .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

export function compareVersions(older: DocumentVersion, newer: DocumentVersion): VersionComparison {
  const oldLines = new Set(textLines(older.content));
  const newLines = new Set(textLines(newer.content));
  return {
    wordsDelta: newer.wordCount - older.wordCount,
    addedLines: [...newLines].filter((line) => !oldLines.has(line)).length,
    removedLines: [...oldLines].filter((line) => !newLines.has(line)).length,
  };
}

export interface FinalState {
  final: boolean;
  markedAt: number | null;
}

export function toggleMarkFinal(state: FinalState, now: number): FinalState {
  return state.final ? { final: false, markedAt: null } : { final: true, markedAt: now };
}

/** Mark-as-final and read-only/protected modes all block editing. */
export function editingAllowed(mode: OpenMode, finalState: FinalState): boolean {
  return canEditInMode(mode) && !finalState.final;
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

/** User templates are .dotx/.dotm files (Word custom template formats). */
export function isUserTemplateFile(name: string): boolean {
  return /\.(dotx|dotm)$/i.test(name.trim());
}

export function registerUserTemplate(
  list: DocumentTemplate[],
  fileName: string,
): DocumentTemplate[] {
  if (!isUserTemplateFile(fileName)) return list;
  const title = fileName.replace(/\.(dotx|dotm)$/i, '');
  const id = `custom:${title.toLowerCase()}`;
  if (list.some((item) => item.id === id)) return list;
  return [...list, { id, title, category: 'Custom', custom: true }];
}

export function templateCategories(list: DocumentTemplate[]): string[] {
  return [...new Set(list.map((item) => item.category))].sort();
}

export function searchTemplates(
  list: DocumentTemplate[],
  query: string,
  category?: string,
): DocumentTemplate[] {
  const needle = query.trim().toLowerCase();
  return list.filter(
    (item) =>
      (!category || item.category === category) &&
      (!needle ||
        item.title.toLowerCase().includes(needle) ||
        item.category.toLowerCase().includes(needle)),
  );
}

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

/** Returns error codes; empty means the export can run. */
export function validatePdfExportOptions(options: PdfExportOptions, pageCount: number): string[] {
  const errors: string[] = [];
  if (options.range === 'pages') {
    if (!options.pages.trim()) errors.push('pages-required');
    else if (!/^[\d,\s-]+$/.test(options.pages)) errors.push('pages-invalid');
    else {
      const numbers = options.pages.match(/\d+/g)?.map(Number) ?? [];
      if (numbers.some((n) => n < 1 || n > Math.max(1, pageCount))) {
        errors.push('pages-out-of-range');
      }
    }
  }
  return errors;
}

/** Close with unsaved changes prompts Save / Don't Save / Cancel. */
export function closeDecision(dirty: boolean): 'close' | 'prompt' {
  return dirty ? 'prompt' : 'close';
}

export interface TellMeCommand {
  id: string;
  label: string;
  keywords: string;
}

/** Tell Me / Search box: substring match over label + keywords, label hits first. */
export function searchCommands(commands: TellMeCommand[], query: string): TellMeCommand[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return commands;
  const labelHits = commands.filter((cmd) => cmd.label.toLowerCase().includes(needle));
  const keywordHits = commands.filter(
    (cmd) => !labelHits.includes(cmd) && cmd.keywords.toLowerCase().includes(needle),
  );
  return [...labelHits, ...keywordHits];
}

export const TEXT_ENCODINGS = ['utf-8', 'windows-1250', 'iso-8859-2', 'windows-1252'] as const;

export type TextEncoding = (typeof TEXT_ENCODINGS)[number];

export function normalizeTextEncoding(value: unknown): TextEncoding {
  return TEXT_ENCODINGS.includes(value as TextEncoding) ? (value as TextEncoding) : 'utf-8';
}
