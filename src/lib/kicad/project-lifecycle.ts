/**
 * KiCad project lifecycle (parity §1): new-project wizard validation,
 * dirty-document save planning (save all / save as / save a copy),
 * autosave + rotating backups + crash recovery, external-change
 * detection, legacy-format migration planning, path-variable scopes,
 * embedded-file inventory, version snapshots + lock presence, visual
 * revision diff summaries, and the annotation/ERC/DRC change log.
 *
 * Pure and deterministic: callers pass timestamps and file contents;
 * nothing here touches the filesystem, so the panel, the server
 * procedures (auto-MCP) and tests share one implementation.
 */
import { serializeFootprint, serializeSymbolLibrary } from './library-files';
import { migrateLegacyFootprintLibrary, migrateLegacySymbolLibrary } from './library-legacy';
import { classifyProjectFile, type ProjectFileEntry } from './project';
import { BUILTIN_TEMPLATES } from './project-templates';
import { semanticDiff } from './round-trip';
import type { PinElectricalType } from './symbol-library';

export interface ProjectFileText {
  path: string;
  text: string;
}

/** FNV-1a 32-bit content hash, hex — stable across runs and platforms. */
export function hashProjectText(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

const basename = (path: string) => path.split(/[\\/]/).pop() ?? path;
const dirname = (path: string) => {
  const index = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
  return index > 0 ? path.slice(0, index) : '';
};
const joinPath = (dir: string, name: string) =>
  dir ? `${dir.replace(/[\\/]+$/, '')}/${name}` : name;

/** KiCad-safe project name: word chars, dots and dashes; never empty. */
export function sanitizeProjectName(name: string): string {
  const clean = name
    .trim()
    .replace(/\.(kicad_pro|kicad_sch|kicad_pcb)$/i, '')
    .replace(/[^\w.-]+/g, '_')
    .replace(/^[._-]+|[._-]+$/g, '');
  return clean || 'untitled';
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

/** New-project wizard: validate name/location/template, plan the files. */
export function planNewProject(spec: NewProjectSpec): NewProjectPlan {
  const errors: string[] = [];
  const name = sanitizeProjectName(spec.name);
  if (!spec.name.trim()) errors.push('Project name is required');
  const location = spec.location.trim().replace(/\\/g, '/').replace(/\/+$/, '');
  if (location.startsWith('/') || location.split('/').includes('..')) {
    errors.push('Location must be a workspace-relative path');
  }
  const templateId = spec.templateId?.trim() ? spec.templateId.trim() : null;
  if (templateId && !BUILTIN_TEMPLATES.some((template) => template.id === templateId)) {
    errors.push(`Unknown template: ${templateId}`);
  }
  const directory = joinPath(location, name);
  const files = [
    `${directory}/${name}.kicad_pro`,
    `${directory}/${name}.kicad_prl`,
    `${directory}/${name}.kicad_sch`,
    `${directory}/${name}.kicad_pcb`,
    `${directory}/sym-lib-table`,
    `${directory}/fp-lib-table`,
  ];
  const existing = new Set((spec.existingPaths ?? []).map((path) => path.replace(/\\/g, '/')));
  for (const file of files) {
    if (existing.has(file)) errors.push(`Already exists: ${file}`);
  }
  return { ok: errors.length === 0, errors, name, directory, templateId, files };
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

/** Save project: every dirty writable document, one command. */
export function planSaveAll(documents: ProjectDocument[]): {
  entries: SavePlanEntry[];
  toSave: string[];
  blockedReadOnly: string[];
} {
  const entries = documents.map((doc): SavePlanEntry => {
    if (!doc.dirty) return { path: doc.path, action: 'skip-clean', reason: 'no changes' };
    if (doc.readOnly) {
      return { path: doc.path, action: 'skip-read-only', reason: 'opened read-only' };
    }
    return { path: doc.path, action: 'save', reason: 'unsaved changes' };
  });
  return {
    entries,
    toSave: entries.filter((entry) => entry.action === 'save').map((entry) => entry.path),
    blockedReadOnly: entries
      .filter((entry) => entry.action === 'skip-read-only')
      .map((entry) => entry.path),
  };
}

const PROJECT_EXTENSIONS = [
  '.kicad_pro',
  '.kicad_prl',
  '.kicad_sch',
  '.kicad_pcb',
  '.kicad_dru',
  '.kicad_wks',
];

/**
 * Save As: copy the project under a new name/location. Project-named
 * files are renamed, library-table URIs that pointed into the old
 * project directory are relinked to `${KIPRJMOD}` form, and the
 * `.kicad_pro` meta filename follows the new name.
 */
export function planSaveAs(
  files: ProjectFileText[],
  oldName: string,
  newNameRaw: string,
  newLocation = '',
): { name: string; directory: string; files: ProjectFileText[]; relinked: string[] } {
  const name = sanitizeProjectName(newNameRaw);
  const oldBase = sanitizeProjectName(oldName);
  const directory = joinPath(newLocation.trim().replace(/\\/g, '/').replace(/\/+$/, ''), name);
  const relinked: string[] = [];
  const out = files.map((file) => {
    const base = basename(file.path);
    const ext = PROJECT_EXTENSIONS.find(
      (candidate) => base.toLowerCase() === `${oldBase.toLowerCase()}${candidate}`,
    );
    const renamed = ext ? `${name}${ext}` : base;
    let text = file.text;
    if (renamed.endsWith('.kicad_pro')) {
      text = text.replace(/"filename":\s*"[^"]*\.kicad_pro"/, `"filename": "${name}.kicad_pro"`);
    }
    if (base === 'sym-lib-table' || base === 'fp-lib-table') {
      const before = text;
      text = text.replace(/\(uri\s+"([^"]+)"\)/g, (whole, uri: string) => {
        // Absolute or old-project-relative URIs become project-relative.
        const marker = `/${oldBase}/`;
        const index = uri.replace(/\\/g, '/').indexOf(marker);
        if (index >= 0) return `(uri "\${KIPRJMOD}/${uri.slice(index + marker.length)}")`;
        if (uri.startsWith(`${oldBase}/`))
          return `(uri "\${KIPRJMOD}/${uri.slice(oldBase.length + 1)}")`;
        return whole;
      });
      if (text !== before) relinked.push(base);
    }
    const subdir = dirname(file.path).split('/').slice(1).join('/');
    return { path: joinPath(joinPath(directory, subdir), renamed), text };
  });
  return { name, directory, files: out, relinked };
}

/** Save a Copy: `<name>-copy.<ext>` (then `-copy-2`, …) beside the original. */
export function saveCopyPath(path: string, existingPaths: string[] = []): string {
  const existing = new Set(existingPaths);
  const dir = dirname(path);
  const base = basename(path);
  const dot = base.lastIndexOf('.');
  const stem = dot > 0 ? base.slice(0, dot) : base;
  const ext = dot > 0 ? base.slice(dot) : '';
  for (let n = 1; ; n++) {
    const candidate = joinPath(dir, `${stem}-copy${n > 1 ? `-${n}` : ''}${ext}`);
    if (!existing.has(candidate)) return candidate;
  }
}

export interface AutosavePolicy {
  enabled: boolean;
  /** Minutes between autosaves, per document kind (default 5). */
  intervalMinutes: Partial<Record<ProjectDocumentKind, number>> & { default?: number | undefined };
}

export const DEFAULT_AUTOSAVE_POLICY: AutosavePolicy = {
  enabled: true,
  intervalMinutes: { default: 5, schematic: 5, board: 5 },
};

export function normalizeAutosavePolicy(raw: unknown): AutosavePolicy {
  const record =
    typeof raw === 'object' && raw !== null && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const intervals =
    typeof record.intervalMinutes === 'object' &&
    record.intervalMinutes !== null &&
    !Array.isArray(record.intervalMinutes)
      ? (record.intervalMinutes as Record<string, unknown>)
      : {};
  const clean: AutosavePolicy['intervalMinutes'] = { ...DEFAULT_AUTOSAVE_POLICY.intervalMinutes };
  for (const [key, value] of Object.entries(intervals)) {
    if (typeof value === 'number' && Number.isFinite(value)) {
      clean[key as ProjectDocumentKind] = Math.min(120, Math.max(1, Math.round(value)));
    }
  }
  return {
    enabled: record.enabled !== false && DEFAULT_AUTOSAVE_POLICY.enabled,
    intervalMinutes: clean,
  };
}

/** Which dirty documents are due an autosave at `now` (epoch ms). */
export function autosaveDue(
  policy: AutosavePolicy,
  documents: Array<
    ProjectDocument & { lastAutosaveAt?: number | undefined; lastEditAt?: number | undefined }
  >,
  now: number,
): string[] {
  if (!policy.enabled) return [];
  return documents
    .filter((doc) => doc.dirty && !doc.readOnly)
    .filter((doc) => {
      const minutes = policy.intervalMinutes[doc.kind] ?? policy.intervalMinutes.default ?? 5;
      const since = doc.lastAutosaveAt ?? doc.lastEditAt ?? 0;
      return now - since >= minutes * 60_000;
    })
    .map((doc) => doc.path);
}

/** Autosave file name KiCad-style: `~<name>.kicad_sch` beside the original. */
export function autosavePath(path: string): string {
  return joinPath(dirname(path), `~${basename(path)}`);
}

export interface BackupPlan {
  /** New backup file to write for this save. */
  create: string;
  /** Existing backups to delete so at most `keep` remain (newest kept). */
  prune: string[];
}

/** Rotating backups on save: `<file>.bak-<yyyymmdd-hhmmss>`, keep N. */
export function planBackup(
  path: string,
  existingBackups: string[],
  keep: number,
  now: Date,
): BackupPlan {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
  const create = `${path}.bak-${stamp}`;
  const sorted = [...existingBackups].sort().reverse();
  const prune = sorted.slice(Math.max(0, keep - 1));
  return { create, prune };
}

export interface RecoveryOffer {
  path: string;
  autosavePath: string;
  /** Autosave is newer than the last explicit save. */
  offer: boolean;
  reason: string;
}

/** Crash recovery: offer the autosave when it beats the saved file. */
export function recoveryOffers(
  documents: Array<{
    path: string;
    savedAt?: number | undefined;
    autosaveAt?: number | undefined;
    autosaveHash?: string | undefined;
    savedHash?: string | undefined;
  }>,
): RecoveryOffer[] {
  return documents
    .filter((doc) => doc.autosaveAt !== undefined)
    .map((doc) => {
      const newer = (doc.autosaveAt ?? 0) > (doc.savedAt ?? 0);
      const differs =
        doc.autosaveHash !== undefined &&
        doc.savedHash !== undefined &&
        doc.autosaveHash !== doc.savedHash;
      const offer = newer && differs;
      return {
        path: doc.path,
        autosavePath: autosavePath(doc.path),
        offer,
        reason: offer
          ? 'autosave is newer than the saved file and content differs'
          : newer
            ? 'autosave matches the saved file'
            : 'saved file is newer than the autosave',
      };
    });
}

export type ExternalChangeState =
  'unchanged' | 'changed-clean' | 'changed-dirty-conflict' | 'deleted-clean' | 'deleted-dirty';

/**
 * External-change detection: compare the hash we loaded/saved with
 * what is on disk now. Clean documents reload silently; dirty ones
 * need the reload / keep-mine prompt.
 */
export function externalChangeState(
  doc: ProjectDocument,
  diskText: string | null,
): { state: ExternalChangeState; prompt: boolean } {
  if (diskText === null) {
    return doc.dirty
      ? { state: 'deleted-dirty', prompt: true }
      : { state: 'deleted-clean', prompt: false };
  }
  if (doc.savedHash !== undefined && hashProjectText(diskText) === doc.savedHash) {
    return { state: 'unchanged', prompt: false };
  }
  return doc.dirty
    ? { state: 'changed-dirty-conflict', prompt: true }
    : { state: 'changed-clean', prompt: false };
}

/** Files outside the workspace open read-only (Save As to edit). */
export function openModeFor(path: string, workspaceRoot: string): 'read-write' | 'read-only' {
  const normalise = (value: string) => value.replace(/\\/g, '/').replace(/\/+$/, '');
  const root = normalise(workspaceRoot);
  const target = normalise(path);
  if (!root) return target.startsWith('/') ? 'read-only' : 'read-write';
  return target === root || target.startsWith(`${root}/`) ? 'read-write' : 'read-only';
}

export type LegacyKind =
  'project' | 'schematic' | 'board' | 'symbol-library' | 'footprint-library' | 'doc';

export function legacyKindOf(path: string): LegacyKind | null {
  const lower = path.toLowerCase();
  if (lower.endsWith('.pro')) return 'project';
  if (lower.endsWith('.sch')) return 'schematic';
  if (lower.endsWith('.brd')) return 'board';
  if (lower.endsWith('.lib')) return 'symbol-library';
  if (lower.endsWith('.mod')) return 'footprint-library';
  if (lower.endsWith('.dcm')) return 'doc';
  return null;
}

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

/**
 * Legacy project migration with report. Symbol/footprint libraries
 * convert through the real legacy parsers; legacy schematic/board/
 * project files are detected and routed with explicit guidance
 * (their geometry needs KiCad's own converter — never faked).
 */
export function planLegacyMigration(files: ProjectFileText[]): {
  entries: LegacyMigrationEntry[];
  converted: number;
  guidance: number;
} {
  const entries: LegacyMigrationEntry[] = [];
  for (const file of files) {
    const kind = legacyKindOf(file.path);
    if (!kind) continue;
    const stem = basename(file.path).replace(/\.[^.]+$/, '');
    if (kind === 'symbol-library') {
      const migration = migrateLegacySymbolLibrary(file.text);
      entries.push({
        path: file.path,
        kind,
        target: `${stem}.kicad_sym`,
        action: 'convert',
        notes: migration.report,
        text: serializeSymbolLibrary(
          migration.symbols.map((symbol) => ({
            libId: `${stem}:${symbol.name}`,
            name: symbol.name,
            referencePrefix: symbol.referencePrefix,
            description: symbol.description,
            keywords: '',
            footprint: symbol.footprint,
            graphics: [],
            pins: symbol.pins.map((pin) => ({
              ...pin,
              angle: 0,
              length: 2.54,
              electricalType: pin.electricalType as PinElectricalType,
            })),
          })),
        ),
      });
    } else if (kind === 'footprint-library') {
      const migration = migrateLegacyFootprintLibrary(file.text);
      const footprint = migration.footprints[0];
      entries.push({
        path: file.path,
        kind,
        target: `${stem}.pretty/${footprint?.name ?? stem}.kicad_mod`,
        action: 'convert',
        notes: migration.report,
        text: footprint
          ? serializeFootprint({
              name: footprint.name,
              layer: 'F.Cu',
              description: footprint.description,
              tags: '',
              attributes: [],
              graphics: [],
              models: [],
              preserved: [],
              pads: footprint.pads.map((pad) => ({
                number: pad.number,
                type: pad.type,
                shape: pad.drill > 0 ? 'circle' : 'rect',
                x: pad.x,
                y: pad.y,
                angle: 0,
                width: pad.width,
                height: pad.height,
                ...(pad.drill > 0 ? { drill: pad.drill } : {}),
                layers: pad.type === 'smd' ? ['F.Cu', 'F.Paste', 'F.Mask'] : ['*.Cu', '*.Mask'],
              })),
            })
          : undefined,
      });
    } else if (kind === 'doc') {
      entries.push({
        path: file.path,
        kind,
        target: null,
        action: 'guidance',
        notes: ['.dcm descriptions merge into the converted .kicad_sym symbol fields'],
      });
    } else {
      const target =
        kind === 'project'
          ? `${stem}.kicad_pro`
          : kind === 'schematic'
            ? `${stem}.kicad_sch`
            : `${stem}.kicad_pcb`;
      entries.push({
        path: file.path,
        kind,
        target,
        action: 'guidance',
        notes: [
          `legacy ${kind} geometry converts in KiCad itself (open + save as ${target}); ` +
            'Dockflow detects and inventories it, libraries convert natively',
        ],
      });
    }
  }
  return {
    entries,
    converted: entries.filter((entry) => entry.action === 'convert').length,
    guidance: entries.filter((entry) => entry.action === 'guidance').length,
  };
}

export interface PathVariable {
  name: string;
  value: string;
  scope: 'global' | 'project';
  /** Project value shadows a global of the same name. */
  shadowsGlobal: boolean;
}

/** Path variables editor model: global + project scope, project wins. */
export function mergePathVariables(
  globalVars: Record<string, string>,
  projectVars: Record<string, string>,
): { variables: PathVariable[]; effective: Record<string, string>; errors: string[] } {
  const errors: string[] = [];
  const validName = /^[A-Z][A-Z0-9_]*$/;
  const variables: PathVariable[] = [];
  const effective: Record<string, string> = {};
  for (const [name, value] of Object.entries(globalVars)) {
    if (!validName.test(name)) errors.push(`Invalid path variable name: ${name}`);
    variables.push({ name, value, scope: 'global', shadowsGlobal: false });
    effective[name] = value;
  }
  for (const [name, value] of Object.entries(projectVars)) {
    if (!validName.test(name)) errors.push(`Invalid path variable name: ${name}`);
    variables.push({
      name,
      value,
      scope: 'project',
      shadowsGlobal: name in globalVars,
    });
    effective[name] = value;
  }
  variables.sort((a, b) => a.name.localeCompare(b.name) || a.scope.localeCompare(b.scope));
  return { variables, effective, errors };
}

export interface EmbeddedFile {
  path: string;
  category: 'font' | 'datasheet' | 'model-3d' | 'image' | 'other';
  bytes: number;
}

/** Embedded files manager inventory over the project file list. */
export function embeddedFiles(files: ProjectFileText[]): {
  files: EmbeddedFile[];
  totalBytes: number;
  byCategory: Record<EmbeddedFile['category'], number>;
} {
  const categoryOf = (path: string): EmbeddedFile['category'] | null => {
    const lower = path.toLowerCase();
    if (/\.(ttf|otf|woff2?)$/.test(lower)) return 'font';
    if (/\.pdf$/.test(lower)) return 'datasheet';
    if (/\.(step|stp|wrl|vrml|iges|igs|obj|stl)$/.test(lower)) return 'model-3d';
    if (/\.(png|jpe?g|svg|bmp)$/.test(lower)) return 'image';
    if (lower.includes('/embedded/') || lower.startsWith('embedded/')) return 'other';
    return null;
  };
  const found: EmbeddedFile[] = [];
  for (const file of files) {
    const category = categoryOf(file.path);
    if (!category) continue;
    found.push({
      path: file.path,
      category,
      bytes: new TextEncoder().encode(file.text).length,
    });
  }
  const byCategory: Record<EmbeddedFile['category'], number> = {
    font: 0,
    datasheet: 0,
    'model-3d': 0,
    image: 0,
    other: 0,
  };
  for (const file of found) byCategory[file.category] += 1;
  return {
    files: found.sort((a, b) => a.path.localeCompare(b.path)),
    totalBytes: found.reduce((sum, file) => sum + file.bytes, 0),
    byCategory,
  };
}

/** Project notes / README for the project home. */
export function projectNotes(files: ProjectFileText[]): { path: string; text: string } | null {
  const notes = files
    .filter((file) => classifyProjectFile(file.path).kind === 'notes')
    .sort((a, b) => a.path.localeCompare(b.path));
  const first = notes[0];
  return first ? { path: first.path, text: first.text.slice(0, 20_000) } : null;
}

export interface VersionSnapshot {
  id: string;
  label: string;
  createdAt: number;
  files: Array<{ path: string; hash: string; bytes: number }>;
}

/** Snapshot the current project files as a restorable version. */
export function makeSnapshot(
  files: ProjectFileText[],
  label: string,
  now: number,
): VersionSnapshot {
  const entries = files
    .map((file) => ({
      path: file.path,
      hash: hashProjectText(file.text),
      bytes: new TextEncoder().encode(file.text).length,
    }))
    .sort((a, b) => a.path.localeCompare(b.path));
  return {
    id: hashProjectText(entries.map((entry) => `${entry.path}:${entry.hash}`).join('\n')),
    label: label.trim() || new Date(now).toISOString(),
    createdAt: now,
    files: entries,
  };
}

/** Restore plan: which files change, appear, or disappear vs current. */
export function planSnapshotRestore(
  snapshot: VersionSnapshot,
  current: ProjectFileText[],
): { changed: string[]; added: string[]; removed: string[]; unchanged: string[] } {
  const currentByPath = new Map(current.map((file) => [file.path, hashProjectText(file.text)]));
  const snapshotPaths = new Set(snapshot.files.map((file) => file.path));
  const changed: string[] = [];
  const added: string[] = [];
  const unchanged: string[] = [];
  for (const file of snapshot.files) {
    const hash = currentByPath.get(file.path);
    if (hash === undefined) added.push(file.path);
    else if (hash !== file.hash) changed.push(file.path);
    else unchanged.push(file.path);
  }
  const removed = current.map((file) => file.path).filter((path) => !snapshotPaths.has(path));
  return { changed, added, removed, unchanged };
}

export interface LockPresence {
  path: string;
  owner: string;
  /** Another writer holds the document. */
  lockedByOther: boolean;
  stale: boolean;
}

/** Lock file / single-writer presence (`~<file>.lck` JSON contents). */
export function lockPresence(
  path: string,
  lockText: string | null,
  self: string,
  now: number,
  staleAfterMs = 5 * 60_000,
): LockPresence {
  if (!lockText) return { path, owner: '', lockedByOther: false, stale: false };
  let owner = '';
  let heartbeat = 0;
  try {
    const parsed: unknown = JSON.parse(lockText);
    if (typeof parsed === 'object' && parsed !== null) {
      const record = parsed as Record<string, unknown>;
      if (typeof record.owner === 'string') owner = record.owner;
      if (typeof record.heartbeat === 'number') heartbeat = record.heartbeat;
    }
  } catch {
    owner = lockText.trim().slice(0, 100);
  }
  const stale = heartbeat > 0 && now - heartbeat > staleAfterMs;
  return { path, owner, lockedByOther: owner !== '' && owner !== self && !stale, stale };
}

export function lockFilePath(path: string): string {
  return joinPath(dirname(path), `~${basename(path)}.lck`);
}

/**
 * Visual diff summary between two revisions of a sheet/board:
 * semantic node changes grouped for display (added/removed/changed
 * named), plus whether the file is plain-text diffable for git.
 */
export function revisionDiff(
  path: string,
  beforeText: string,
  afterText: string,
): {
  path: string;
  kind: ProjectDocumentKind;
  gitDiffable: boolean;
  identical: boolean;
  added: string[];
  removed: string[];
  changed: string[];
  summary: string;
} {
  const kind = classifyProjectFile(path).kind;
  const gitDiffable = !/\.(zip|png|jpe?g|pdf|step|stp)$/i.test(path);
  const identical = hashProjectText(beforeText) === hashProjectText(afterText);
  if (
    identical ||
    !(kind === 'schematic' || kind === 'board' || kind === 'symbol-library' || kind === 'footprint')
  ) {
    return {
      path,
      kind,
      gitDiffable,
      identical,
      added: [],
      removed: [],
      changed: identical ? [] : [basename(path)],
      summary: identical ? 'identical' : 'content changed (text diff)',
    };
  }
  const diff = semanticDiff(beforeText, afterText);
  const added = diff.added;
  const removed = diff.removed;
  const changed = diff.changed.map((entry) => entry.key);
  return {
    path,
    kind,
    gitDiffable,
    identical: added.length + removed.length + changed.length === 0,
    added,
    removed,
    changed,
    summary: `${added.length} added, ${removed.length} removed, ${changed.length} changed`,
  };
}

export interface CheckRunRecord {
  at: number;
  kind: 'annotation' | 'erc' | 'drc';
  errors: number;
  warnings: number;
  note?: string | undefined;
}

/** Change log generated from annotation/ERC/DRC runs (markdown). */
export function changeLogFromRuns(projectName: string, runs: CheckRunRecord[]): string {
  const sorted = [...runs].sort((a, b) => a.at - b.at);
  const lines = [`# ${sanitizeProjectName(projectName)} — change log`, ''];
  for (const run of sorted) {
    const when = new Date(run.at).toISOString().slice(0, 16).replace('T', ' ');
    const label = run.kind === 'annotation' ? 'Annotation' : run.kind.toUpperCase();
    lines.push(
      `- ${when} — ${label}: ${run.errors} error(s), ${run.warnings} warning(s)` +
        (run.note ? ` — ${run.note}` : ''),
    );
  }
  if (sorted.length === 0) lines.push('- No annotation/ERC/DRC runs recorded yet.');
  return `${lines.join('\n')}\n`;
}
