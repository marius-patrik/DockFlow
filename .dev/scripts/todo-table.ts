/**
 * Canonical PLAN table merge (`.agents/PLAN.md`, symlinked `PLAN.md`):
 * TODO, BACKLOG and DECISIONS are sections in one file, each section
 * containing only its table, all frontmatter at the top (2026-12-28). Legacy split files (`.agents/TODO.md`,
 * `.agents/BACKLOG.md`, `.agents/DECISIONS.md`) stay recognised so old
 * branches merge cleanly into PLAN sections.
 *
 * Format (2026-12-28): Item | Priority | Active | Branch | Files |
 * Status/counts — the row number is merged into Item (`1. Name`), there
 * is no Section column (the PLAN section is the section), and Related
 * artefacts is called Files. The parser also accepts the legacy 8-cell
 * format (# | Item | Section | Priority | Active | Branch | Related
 * artefacts | Status/counts) and always emits 6 cells.
 *
 * Root cause of the 332-row duplication (2026-12-28): land-all unioned
 * markdown table rows keyed by row NUMBER only, numbers collided across
 * distinct items, and whole older copies of the table/checklist fused in
 * as extra lines. Rows are therefore keyed by ITEM (normalised title),
 * variants merge field-wise (status/branch/files union, issue links
 * preserved), and the output is one
 * table under the ours header. Used by land-all conflict resolution and
 * the git merge driver (`.dev/scripts/todo-merge-driver.ts`); the
 * merge-artefacts gate fails CI if duplicates ever land anyway.
 *
 * The three-text form is a real 3-way merge (ours, base, theirs), never
 * a union of all three: a row deleted on one side and unchanged on the
 * other stays deleted (completed rows never resurrect from the base or
 * a stale branch), a row deleted on one side and changed on the other
 * keeps the changed variant, and a cell changed on one side only takes
 * that side's value instead of unioning the stale base value back in.
 */
export interface TodoRow {
  cells: string[]; // [Item ("88. Name"), Priority, Active, Branch, Files, Status]
  line: number;
  section: PlanSection;
}

export const PLAN_PATH = '.agents/PLAN.md';

export const PLAN_SECTIONS = ['TODO', 'BACKLOG', 'DECISIONS'] as const;

export type PlanSection = (typeof PLAN_SECTIONS)[number];

export const LEGACY_TODO_PATHS = new Set([
  '.agents/TODO.md',
  '.agents/BACKLOG.md',
  '.agents/DECISIONS.md',
]);

export const TODO_PATHS = new Set([PLAN_PATH, 'PLAN.md', ...LEGACY_TODO_PATHS]);

/**
 * Explicit approval marker in a row's Status/counts cell. Planning is
 * active TODO work only while the plan is being written; once the plan
 * is written and the remaining step is the owner's approval, the row
 * carries this marker and lives in DECISIONS (2026-12-28). The
 * marker is a structural field, so the gate checks
 * placement mechanically — approved direction with implementation
 * remaining carries no marker and stays in TODO.
 */
export const NEEDS_MAINTAINER_APPROVAL_MARKER =
  'Needs maintainer approval — do not implement until approved';

/**
 * Not-agent-closable marker (2026-12-30): anything that is not
 * agent-closable is a decision. A row whose remaining step is a
 * maintainer judgement or ceremony, a host flip or live-host run, a
 * live key or auth, or another exact blocker an agent cannot close
 * carries this marker, names the blocker in Status/counts, and lives
 * in DECISIONS. A partially closable row keeps its agent part in
 * TODO and its gated remainder as a DECISIONS row with this marker.
 */
export const NOT_AGENT_CLOSABLE_MARKER = 'Not agent-closable — DECISIONS';

export const PLAN_OPEN_BOX_CAP = 12;

/** Umbrella/programme title markers a one-task row never carries. */
export const PLAN_UMBRELLA_TITLE =
  /\b(remaining checklist|remaining sections|full parity|programme|program|checklist sections|compound clauses|long-tail)\b/i;

export const EDITOR_PARITY_MARKER = 'Editor parity checklist — BACKLOG';

export const BACKLOG_LATER_MARKER = 'Later — BACKLOG';

/** Pre-2026-12-29 marker, recognised so old branches merge into BACKLOG. */
export const LEGACY_BACKLOG_MARKER = 'New implementation — BACKLOG until TODO fixes clear';

export interface MergedTodoRow {
  cells: string[];
  section: PlanSection;
  first: number;
}
