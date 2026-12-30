import type { VectorDocument } from './model';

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

// --- Version history ---------------------------------------------------
export interface DocumentVersion {
  id: string;
  label: string;
  savedAt: number;
  document: VectorDocument;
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
