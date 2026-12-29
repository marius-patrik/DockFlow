/**
 * Templates, recent documents and version history (parity §1,
 * slice 12) — split from lifecycle.ts; re-exported there.
 */
import { collectNodes, createFromSpec, INTENT_PRESETS, specFromPreset } from './lifecycle';
import { newId, normalizeDocument, type VectorDocument } from './model';
import { ILLUSTRATOR_TEXT_FONT_SIZE } from './text';

// --- Templates ---------------------------------------------------------
export interface TemplateDef {
  id: string;
  name: string;
  category: string;
  builtin: boolean;
  /** Preview swatches (thumbnail colours) + artboard aspect. */
  preview: { colors: string[]; aspect: number; label: string };
  document: VectorDocument;
}
function templateDocument(
  name: string,
  presetId: string,
  shapes: { x: number; y: number; w: number; h: number; color: string }[],
  headline: string,
): VectorDocument {
  const preset = INTENT_PRESETS.find((p) => p.id === presetId) ?? INTENT_PRESETS[0];
  const doc = createFromSpec(specFromPreset(preset, name));
  doc.nodes = [
    ...shapes.map((shape, index) => ({
      kind: 'shape' as const,
      id: `template-shape-${index + 1}`,
      name: `Shape ${index + 1}`,
      shape: 'rect' as const,
      x: shape.x,
      y: shape.y,
      width: shape.w,
      height: shape.h,
      appearance: {
        opacity: 1,
        items: [
          {
            id: `template-fill-${index + 1}`,
            kind: 'fill' as const,
            paint: { type: 'solid' as const, color: shape.color },
            opacity: 1,
            blendMode: 'normal' as const,
            visible: true,
          },
        ],
      },
      visible: true,
      locked: false,
      layerId: doc.activeLayerId,
    })),
    {
      kind: 'text' as const,
      id: 'template-headline',
      name: 'Headline',
      text: headline,
      x: shapes[0]?.x ?? 40,
      y: (shapes[0]?.y ?? 40) + 24,
      fontSize: ILLUSTRATOR_TEXT_FONT_SIZE.templateHeadline,
      character: { fontFamily: 'Noto Sans' },
      appearance: {
        opacity: 1,
        items: [
          {
            id: 'template-text-fill',
            kind: 'fill' as const,
            paint: { type: 'solid' as const, color: '#1c1c1e' },
            opacity: 1,
            blendMode: 'normal' as const,
            visible: true,
          },
        ],
      },
      visible: true,
      locked: false,
      layerId: doc.activeLayerId,
    },
  ];
  return doc;
}
export function builtinTemplates(): TemplateDef[] {
  const defs: [string, string, string, string, string[]][] = [
    ['tpl-poster', 'Event poster', 'Print', 'print-a4', ['#1971c2', '#ffd43b', '#e03131']],
    ['tpl-flyer', 'Flyer', 'Print', 'print-letter', ['#2f9e44', '#ffffff', '#1c1c1e']],
    ['tpl-social', 'Social post', 'Web', 'art-square', ['#7048e8', '#f783ac', '#ffffff']],
    ['tpl-banner', 'Web banner', 'Web', 'web-1920', ['#0c4a6e', '#38bdf8', '#f8fafc']],
    [
      'tpl-app-icon',
      'App icon sheet',
      'Mobile',
      'mobile-iphone',
      ['#f08c00', '#1c1c1e', '#ffffff'],
    ],
    ['tpl-story', 'Story', 'Mobile', 'mobile-android', ['#e64980', '#ffd43b', '#1c1c1e']],
    ['tpl-title-safe', 'Title safe', 'Film & Video', 'film-hd', ['#111827', '#f9fafb', '#ef4444']],
    [
      'tpl-logo',
      'Logo sheet',
      'Art & Illustration',
      'art-square',
      ['#1c1c1e', '#ffffff', '#1971c2'],
    ],
  ];
  return defs.map(([id, name, category, presetId, colors]) => {
    const document = templateDocument(
      name,
      presetId,
      colors.map((color, index) => ({
        x: 40 + index * 30,
        y: 40 + index * 30,
        w: 220,
        h: 140,
        color,
      })),
      name,
    );
    const board = document.artboards[0];
    return {
      id,
      name,
      category,
      builtin: true,
      preview: {
        colors,
        aspect: board ? board.width / board.height : 4 / 3,
        label: `${category} · ${name}`,
      },
      document,
    };
  });
}
export function templateCategories(templates: TemplateDef[]): string[] {
  return [...new Set(templates.map((t) => t.category))];
}
/** Save the current document as a user template (.ait equivalent). */
export function makeUserTemplate(
  doc: VectorDocument,
  name: string,
  category = 'My templates',
): TemplateDef {
  const document = normalizeDocument(structuredClone(doc));
  document.name = name.slice(0, 200) || 'Template';
  const colors = [...new Set(document.swatches.slice(0, 3).map((s) => s.color))];
  const board = document.artboards[0];
  return {
    id: newId('template'),
    name: document.name,
    category,
    builtin: false,
    preview: {
      colors: colors.length ? colors : ['#cccccc'],
      aspect: board ? board.width / board.height : 1,
      label: `${category} · ${document.name}`,
    },
    document,
  };
}
/** Instantiate a template: fresh copy, template itself untouched. */
export function instantiateTemplate(
  template: TemplateDef,
  name?: string | undefined,
): VectorDocument {
  const doc = normalizeDocument(structuredClone(template.document));
  doc.name = name?.slice(0, 200) || template.name;
  doc.metadata.title = doc.name;
  return doc;
}
export function normalizeTemplates(input: unknown): TemplateDef[] {
  if (!Array.isArray(input)) return [];
  return input
    .filter(
      (t): t is TemplateDef =>
        !!t && typeof t === 'object' && typeof (t as TemplateDef).name === 'string',
    )
    .slice(0, 200)
    .map((t) => ({
      ...t,
      builtin: false,
      document: normalizeDocument(t.document),
      preview: t.preview ?? { colors: ['#cccccc'], aspect: 1, label: t.name },
    }));
}

// --- Recent documents --------------------------------------------------
export interface RecentEntry {
  /** Account document id, or null for a local-only document. */
  documentId: number | null;
  name: string;
  openedAt: number;
  pinned: boolean;
  /** Set when the underlying document no longer exists. */
  missing: boolean;
}
export function recordRecent(
  recents: RecentEntry[],
  entry: { documentId: number | null; name: string },
  now = Date.now(),
  cap = 50,
): RecentEntry[] {
  const existing = recents.find((r) => r.documentId === entry.documentId && r.name === entry.name);
  const rest = recents.filter((r) => r !== existing);
  return [
    {
      documentId: entry.documentId,
      name: entry.name,
      openedAt: now,
      pinned: existing?.pinned ?? false,
      missing: false,
    },
    ...rest,
  ]
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.openedAt - a.openedAt)
    .slice(0, cap);
}
export function toggleRecentPin(recents: RecentEntry[], index: number): RecentEntry[] {
  return recents
    .map((r, i) => (i === index ? { ...r, pinned: !r.pinned } : r))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.openedAt - a.openedAt);
}
export function removeRecent(recents: RecentEntry[], index: number): RecentEntry[] {
  return recents.filter((_, i) => i !== index);
}
export function clearRecents(recents: RecentEntry[], keepPinned = true): RecentEntry[] {
  return keepPinned ? recents.filter((r) => r.pinned) : [];
}
/** Mark entries whose account document is gone as missing. */
export function reconcileRecents(recents: RecentEntry[], existingIds: number[]): RecentEntry[] {
  const existing = new Set(existingIds);
  return recents.map((r) => ({
    ...r,
    missing: r.documentId !== null && !existing.has(r.documentId),
  }));
}
export function normalizeRecents(input: unknown): RecentEntry[] {
  if (!Array.isArray(input)) return [];
  return input
    .filter(
      (r): r is RecentEntry =>
        !!r && typeof r === 'object' && typeof (r as RecentEntry).name === 'string',
    )
    .slice(0, 100)
    .map((r) => ({
      documentId: typeof r.documentId === 'number' ? r.documentId : null,
      name: r.name.slice(0, 200),
      openedAt: typeof r.openedAt === 'number' ? r.openedAt : 0,
      pinned: r.pinned === true,
      missing: r.missing === true,
    }));
}

// --- Version history ---------------------------------------------------
export interface DocumentVersion {
  id: string;
  label: string;
  savedAt: number;
  document: VectorDocument;
}
export function addVersion(
  versions: DocumentVersion[],
  doc: VectorDocument,
  label: string,
  now = Date.now(),
  cap = 50,
): DocumentVersion[] {
  return [
    {
      id: newId('version'),
      label: label.slice(0, 120) || 'Version',
      savedAt: now,
      document: normalizeDocument(structuredClone(doc)),
    },
    ...versions,
  ].slice(0, cap);
}
export interface VersionDiff {
  objectsBefore: number;
  objectsAfter: number;
  artboardsBefore: number;
  artboardsAfter: number;
  addedNames: string[];
  removedNames: string[];
  colorModeChanged: boolean;
  nameChanged: boolean;
}
export function compareVersions(before: VectorDocument, after: VectorDocument): VersionDiff {
  const names = (doc: VectorDocument) => new Map(collectNodes(doc).map((n) => [n.id, n.name]));
  const a = names(before);
  const b = names(after);
  return {
    objectsBefore: a.size,
    objectsAfter: b.size,
    artboardsBefore: before.artboards.length,
    artboardsAfter: after.artboards.length,
    addedNames: [...b].filter(([id]) => !a.has(id)).map(([, name]) => name),
    removedNames: [...a].filter(([id]) => !b.has(id)).map(([, name]) => name),
    colorModeChanged: before.colorMode !== after.colorMode,
    nameChanged: before.name !== after.name,
  };
}
export function normalizeVersions(input: unknown): DocumentVersion[] {
  if (!Array.isArray(input)) return [];
  return input
    .filter(
      (v): v is DocumentVersion =>
        !!v && typeof v === 'object' && !!(v as DocumentVersion).document,
    )
    .slice(0, 50)
    .map((v) => ({
      id: typeof v.id === 'string' ? v.id : newId('version'),
      label: typeof v.label === 'string' ? v.label.slice(0, 120) : 'Version',
      savedAt: typeof v.savedAt === 'number' ? v.savedAt : 0,
      document: normalizeDocument(v.document),
    }));
}
