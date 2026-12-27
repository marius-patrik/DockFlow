/**
 * KiCad project home (parity §1 remainder, slice 41): recent-projects
 * normalisation/search, grouped project tree, templates gallery
 * preview cards, user-templates directory scanning, and title-block /
 * page-settings edits applied to sheet + board. Pure functions over
 * the slice 6/7/8 engines; the panel renders, procedures expose.
 */
import type { Board } from './board';
import { type ProjectFileEntry, projectTree } from './project';
import {
  BUILTIN_TEMPLATES,
  type ProjectFileText,
  type ProjectTemplate,
  parseUserTemplate,
  type RecentProject,
} from './project-templates';
import type { Schematic } from './schematic';
import {
  normalizePageSetup,
  type PageSetup,
  type TitleBlockFields,
} from './schematic-graphics';

const fold = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

// --- Recent projects ---------------------------------------------------------

export const RECENT_PROJECT_CAP = 20;

function nameFromPath(path: string): string {
  const base = path.replace(/\/+$/, '').split('/').pop() ?? path;
  return base.replace(/\.kicad_(pro|sch|pcb)$/i, '') || base || 'untitled';
}

/**
 * Junk-tolerant recent list: drops entries without a path, dedupes by
 * path (newest wins, pinned survives), derives blank names, recomputes
 * `missing` when the existing-paths set is supplied, pinned first then
 * most recent, capped.
 */
export function normalizeRecentProjects(
  input: unknown,
  existingPaths?: string[],
): RecentProject[] {
  if (!Array.isArray(input)) return [];
  const existing = existingPaths ? new Set(existingPaths) : null;
  const byPath = new Map<string, RecentProject>();
  for (const raw of input) {
    if (typeof raw !== 'object' || raw === null) continue;
    const record = raw as Record<string, unknown>;
    const path = typeof record.path === 'string' ? record.path.trim() : '';
    if (!path) continue;
    const openedAt =
      typeof record.openedAt === 'number' && Number.isFinite(record.openedAt)
        ? record.openedAt
        : 0;
    const entry: RecentProject = {
      path,
      name:
        typeof record.name === 'string' && record.name.trim()
          ? record.name.trim()
          : nameFromPath(path),
      pinned: record.pinned === true,
      missing: existing ? !existing.has(path) : record.missing === true,
      openedAt,
    };
    const prior = byPath.get(path);
    if (!prior || entry.openedAt >= prior.openedAt) {
      byPath.set(path, { ...entry, pinned: entry.pinned || (prior?.pinned ?? false) });
    } else if (entry.pinned) {
      byPath.set(path, { ...prior, pinned: true });
    }
  }
  return [...byPath.values()]
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.openedAt - a.openedAt)
    .slice(0, RECENT_PROJECT_CAP);
}

export function searchRecentProjects(list: RecentProject[], query: string): RecentProject[] {
  const needle = fold(query.trim());
  if (!needle) return list;
  return list.filter(
    (entry) => fold(entry.name).includes(needle) || fold(entry.path).includes(needle),
  );
}

export function recentProjectSummary(list: RecentProject[]): {
  total: number;
  pinned: number;
  missing: number;
} {
  return {
    total: list.length,
    pinned: list.filter((entry) => entry.pinned).length,
    missing: list.filter((entry) => entry.missing).length,
  };
}

// --- Project tree ------------------------------------------------------------

export type ProjectTreeGroupId = 'sheets' | 'board' | 'libraries' | 'outputs' | 'project' | 'other';

export interface ProjectTreeGroup {
  id: ProjectTreeGroupId;
  entries: ProjectFileEntry[];
}

const GROUP_OF_KIND: Record<ProjectFileEntry['kind'], ProjectTreeGroupId> = {
  schematic: 'sheets',
  board: 'board',
  'symbol-library': 'libraries',
  footprint: 'libraries',
  'design-rules': 'libraries',
  worksheet: 'libraries',
  output: 'outputs',
  project: 'project',
  'project-local': 'project',
  notes: 'project',
  other: 'other',
};

const GROUP_ORDER: ProjectTreeGroupId[] = [
  'sheets',
  'board',
  'libraries',
  'outputs',
  'project',
  'other',
];

/** Classified project files grouped for the project-home tree view. */
export function projectTreeGroups(paths: string[]): ProjectTreeGroup[] {
  const groups = new Map<ProjectTreeGroupId, ProjectFileEntry[]>(
    GROUP_ORDER.map((id) => [id, []]),
  );
  for (const entry of projectTree([...new Set(paths)])) {
    groups.get(GROUP_OF_KIND[entry.kind])?.push(entry);
  }
  return GROUP_ORDER.map((id) => ({ id, entries: groups.get(id) ?? [] })).filter(
    (group) => group.entries.length > 0,
  );
}

export function projectHomeSummary(paths: string[]): {
  total: number;
  counts: Record<ProjectFileEntry['kind'], number>;
  hasSchematic: boolean;
  hasBoard: boolean;
  hasProject: boolean;
} {
  const counts = {
    project: 0,
    'project-local': 0,
    schematic: 0,
    board: 0,
    'symbol-library': 0,
    footprint: 0,
    'design-rules': 0,
    worksheet: 0,
    output: 0,
    notes: 0,
    other: 0,
  } satisfies Record<ProjectFileEntry['kind'], number>;
  for (const entry of projectTree([...new Set(paths)])) counts[entry.kind] += 1;
  return {
    total: Object.values(counts).reduce((sum, count) => sum + count, 0),
    counts,
    hasSchematic: counts.schematic > 0,
    hasBoard: counts.board > 0,
    hasProject: counts.project > 0,
  };
}

// --- Templates gallery -------------------------------------------------------

export interface TemplatePreview {
  /** Outline rect in a normalised 100×100 preview box. */
  outline: { x: number; y: number; width: number; height: number };
  /** Corner mounting holes, same normalised space. */
  holes: Array<{ x: number; y: number; r: number }>;
}

export interface TemplateCard {
  template: ProjectTemplate;
  source: 'builtin' | 'user';
  areaMm2: number;
  aspectRatio: number;
  preview: TemplatePreview;
}

export function templatePreview(template: ProjectTemplate): TemplatePreview {
  const { widthMm, heightMm } = template.board;
  const scale = 84 / Math.max(widthMm, heightMm, 1);
  const width = Math.max(8, widthMm * scale);
  const height = Math.max(8, heightMm * scale);
  const x = (100 - width) / 2;
  const y = (100 - height) / 2;
  const inset = Math.min(7, width / 5, height / 5);
  return {
    outline: { x, y, width, height },
    holes: [
      { x: x + inset, y: y + inset, r: 2.2 },
      { x: x + width - inset, y: y + inset, r: 2.2 },
      { x: x + inset, y: y + height - inset, r: 2.2 },
      { x: x + width - inset, y: y + height - inset, r: 2.2 },
    ],
  };
}

function toCard(template: ProjectTemplate, source: TemplateCard['source']): TemplateCard {
  return {
    template,
    source,
    areaMm2: Math.round(template.board.widthMm * template.board.heightMm),
    aspectRatio:
      Math.round((template.board.widthMm / Math.max(template.board.heightMm, 0.01)) * 100) / 100,
    preview: templatePreview(template),
  };
}

export function templateGallery(options: {
  query?: string;
  category?: string;
  userTemplates?: ProjectTemplate[];
} = {}): {
  cards: TemplateCard[];
  categories: Array<{ category: string; count: number }>;
} {
  const all = [
    ...BUILTIN_TEMPLATES.map((template) => toCard(template, 'builtin')),
    ...(options.userTemplates ?? []).map((template) => toCard(template, 'user')),
  ];
  const categories: Array<{ category: string; count: number }> = [];
  for (const card of all) {
    const found = categories.find((entry) => entry.category === card.template.category);
    if (found) found.count += 1;
    else categories.push({ category: card.template.category, count: 1 });
  }
  const needle = fold((options.query ?? '').trim());
  const cards = all.filter((card) => {
    if (options.category && card.template.category !== options.category) return false;
    if (!needle) return true;
    return fold(
      `${card.template.name} ${card.template.category} ${card.template.description}`,
    ).includes(needle);
  });
  return { cards, categories };
}

// --- User templates directory ------------------------------------------------

export interface ScannedUserTemplate {
  directory: string;
  template: ProjectTemplate;
  hasIcon: boolean;
  hasInfo: boolean;
  fileCount: number;
}

export interface UserTemplateScan {
  templates: ScannedUserTemplate[];
  errors: Array<{ directory: string; message: string }>;
}

/**
 * Scan a templates directory listing: each `<dir>/template.json`
 * becomes a user template; `icon.svg` / `meta/info.html` presence and
 * per-directory file counts are reported, malformed manifests and
 * duplicate ids land in `errors` instead of throwing.
 */
export function scanUserTemplates(files: ProjectFileText[]): UserTemplateScan {
  const byDirectory = new Map<string, ProjectFileText[]>();
  for (const file of files) {
    const path = file.path.replace(/\\/g, '/').replace(/^\.\//, '');
    const slash = path.lastIndexOf('/');
    const directory = slash >= 0 ? path.slice(0, slash) : '';
    const list = byDirectory.get(directory) ?? [];
    list.push({ path, text: file.text });
    byDirectory.set(directory, list);
  }
  const templates: ScannedUserTemplate[] = [];
  const errors: UserTemplateScan['errors'] = [];
  const seenIds = new Set(BUILTIN_TEMPLATES.map((template) => template.id));
  const directories = [...byDirectory.keys()].sort();
  for (const directory of directories) {
    const entries = byDirectory.get(directory) ?? [];
    const manifest = entries.find(
      (entry) => entry.path === (directory ? `${directory}/template.json` : 'template.json'),
    );
    if (!manifest) continue;
    let template: ProjectTemplate;
    try {
      template = parseUserTemplate(manifest.text);
    } catch (error) {
      errors.push({
        directory: directory || '.',
        message: error instanceof Error ? error.message : 'Invalid template manifest',
      });
      continue;
    }
    if (seenIds.has(template.id)) {
      errors.push({
        directory: directory || '.',
        message: `Duplicate template id: ${template.id}`,
      });
      continue;
    }
    seenIds.add(template.id);
    const prefix = directory ? `${directory}/` : '';
    templates.push({
      directory: directory || '.',
      template,
      hasIcon: entries.some((entry) => entry.path === `${prefix}icon.svg`),
      hasInfo: files.some(
        (file) => file.path.replace(/\\/g, '/') === `${prefix}meta/info.html`,
      ),
      fileCount: files.filter((file) =>
        directory ? file.path.replace(/\\/g, '/').startsWith(prefix) : true,
      ).length,
    });
  }
  return { templates, errors };
}

// --- Title block / page settings ---------------------------------------------

export interface TitleBlockEdit {
  paper?: string;
  portrait?: boolean;
  marginsMm?: number;
  titleBlock?: Partial<TitleBlockFields>;
}

export function normalizeTitleBlockFields(
  input: Partial<TitleBlockFields> | undefined,
): TitleBlockFields {
  const clean = (value: unknown) => (typeof value === 'string' ? value.trim().slice(0, 200) : '');
  return {
    title: clean(input?.title),
    date: clean(input?.date),
    revision: clean(input?.revision),
    company: clean(input?.company),
    comments: Array.isArray(input?.comments)
      ? input.comments.slice(0, 9).map((comment) => clean(comment))
      : [],
  };
}

/** Merge an edit into a page setup, normalised (unknown paper → A4). */
export function applyTitleBlockEdit(setup: PageSetup, edit: TitleBlockEdit): PageSetup {
  return normalizePageSetup({
    paper: edit.paper ?? setup.paper,
    portrait: edit.portrait ?? setup.portrait,
    marginsMm: edit.marginsMm ?? setup.marginsMm,
    titleBlock: normalizeTitleBlockFields({ ...setup.titleBlock, ...edit.titleBlock }),
  });
}

export function applyTitleBlockToSchematic(schematic: Schematic, edit: TitleBlockEdit): Schematic {
  const pageSetup = applyTitleBlockEdit(schematic.pageSetup, edit);
  return { ...schematic, pageSetup, paper: pageSetup.paper };
}

export function applyTitleBlockToBoard(board: Board, edit: TitleBlockEdit): Board {
  const current = board.pageSetup ?? normalizePageSetup(undefined);
  return { ...board, pageSetup: applyTitleBlockEdit(current, edit) };
}

/** Field names whose values differ between two page setups. */
export function titleBlockDiff(before: PageSetup, after: PageSetup): string[] {
  const changed: string[] = [];
  if (before.paper !== after.paper) changed.push('paper');
  if (before.portrait !== after.portrait) changed.push('portrait');
  if (before.marginsMm !== after.marginsMm) changed.push('marginsMm');
  for (const field of ['title', 'date', 'revision', 'company'] as const) {
    if (before.titleBlock[field] !== after.titleBlock[field]) changed.push(field);
  }
  if (before.titleBlock.comments.join('\n') !== after.titleBlock.comments.join('\n')) {
    changed.push('comments');
  }
  return changed;
}
