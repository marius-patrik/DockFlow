import type { ProjectFileEntry } from './project';

export interface ProjectFileText {
  path: string;
  text: string;
}

export interface NewProjectSpec {
  name: string;
  /** Workspace-relative directory the project folder is created in. */
  location: string;
  templateId?: string | undefined;
  /** Paths that already exist, for collision detection. */
  existingPaths?: string[] | undefined;
}

export interface NewProjectPlan {
  ok: boolean;
  errors: string[];
  name: string;
  /** Project directory (location/name), workspace-relative. */
  directory: string;
  templateId: string | null;
  /** Files the wizard creates, relative to the workspace. */
  files: string[];
}

export type ProjectDocumentKind = ProjectFileEntry['kind'];

export interface ProjectDocument {
  path: string;
  kind: ProjectDocumentKind;
  dirty: boolean;
  readOnly?: boolean | undefined;
  /** Hash of the text as last saved/loaded from disk. */
  savedHash?: string | undefined;
  /** Hash of the current in-memory text. */
  currentHash?: string | undefined;
}

export interface SavePlanEntry {
  path: string;
  action: 'save' | 'skip-clean' | 'skip-read-only';
  reason: string;
}

export const PROJECT_EXTENSIONS = [
  '.kicad_pro',
  '.kicad_prl',
  '.kicad_sch',
  '.kicad_pcb',
  '.kicad_dru',
  '.kicad_wks',
];

export interface AutosavePolicy {
  enabled: boolean;
  /** Minutes between autosaves, per document kind (default 5). */
  intervalMinutes: Partial<Record<ProjectDocumentKind, number>> & { default?: number | undefined };
}

export const DEFAULT_AUTOSAVE_POLICY: AutosavePolicy = {
  enabled: true,
  intervalMinutes: { default: 5, schematic: 5, board: 5 },
};

export interface BackupPlan {
  /** New backup file to write for this save. */
  create: string;
  /** Existing backups to delete so at most `keep` remain (newest kept). */
  prune: string[];
}

export interface RecoveryOffer {
  path: string;
  autosavePath: string;
  /** Autosave is newer than the last explicit save. */
  offer: boolean;
  reason: string;
}

export type ExternalChangeState =
  'unchanged' | 'changed-clean' | 'changed-dirty-conflict' | 'deleted-clean' | 'deleted-dirty';

export type LegacyKind =
  'project' | 'schematic' | 'board' | 'symbol-library' | 'footprint-library' | 'doc';

export interface LegacyMigrationEntry {
  path: string;
  kind: LegacyKind;
  /** Modern file the migration produces (null when guidance only). */
  target: string | null;
  action: 'convert' | 'guidance';
  notes: string[];
  /** Converted contents when the engine can produce them directly. */
  text?: string | undefined;
}

export interface PathVariable {
  name: string;
  value: string;
  scope: 'global' | 'project';
  /** Project value shadows a global of the same name. */
  shadowsGlobal: boolean;
}

export interface EmbeddedFile {
  path: string;
  category: 'font' | 'datasheet' | 'model-3d' | 'image' | 'other';
  bytes: number;
}

export interface VersionSnapshot {
  id: string;
  label: string;
  createdAt: number;
  files: Array<{ path: string; hash: string; bytes: number }>;
}

export interface LockPresence {
  path: string;
  owner: string;
  /** Another writer holds the document. */
  lockedByOther: boolean;
  stale: boolean;
}

export interface CheckRunRecord {
  at: number;
  kind: 'annotation' | 'erc' | 'drc';
  errors: number;
  warnings: number;
  note?: string | undefined;
}
