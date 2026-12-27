/**
 * KiCad library/rule/worksheet file formats (slice 8, docs/plans/kicad-editor.md
 * §1/§2.3): `.kicad_sym` symbol libraries, `.pretty/` footprint libraries of
 * `.kicad_mod` files, `.kicad_dru` custom design rules, `.kicad_wks` drawing
 * sheets, and paper/title-block settings. Unknown s-expression nodes are
 * preserved verbatim so newer KiCad fields round-trip.
 */
import {
  atom,
  childList,
  childLists,
  formatNumber,
  headOf,
  list,
  parseSexpr,
  type SExpr,
  type SList,
  scalarAt,
  serializeSexpr,
  str,
} from './sexpr';
import { parseSymbolLibrary, type SymbolDef, symbolDefToSexpr } from './symbol-library';

export {
  type FootprintDef,
  type FootprintGraphicDef,
  type FootprintModelDef,
  type FootprintPadDef,
  type PrettyLibraryResult,
  parseFootprint,
  parsePrettyLibrary,
  serializeFootprint,
  serializePrettyLibrary,
} from './footprint-file';

const num = (node: SList | undefined, index: number, fallback = 0): number => {
  const value = node ? Number(scalarAt(node, index)) : Number.NaN;
  return Number.isFinite(value) ? value : fallback;
};
const point = (node: SList | undefined): [number, number] => [num(node, 1), num(node, 2)];

/* ------------------------------------------------------------------ */
/* .kicad_sym                                                          */
/* ------------------------------------------------------------------ */

export interface SymbolLibraryFile {
  version: number;
  generator: string;
  symbols: SymbolDef[];
}

export function parseSymbolLibraryText(text: string): SymbolLibraryFile {
  const root = parseSexpr(text);
  if (headOf(root) !== 'kicad_symbol_lib') {
    throw new Error('Not a .kicad_sym file: root node must be kicad_symbol_lib');
  }
  return {
    version: num(childList(root, 'version'), 1, 20231120),
    generator: scalarAt(childList(root, 'generator') ?? root, 1) ?? 'dockflow',
    symbols: parseSymbolLibrary(root),
  };
}

export function serializeSymbolLibrary(symbols: SymbolDef[], generator = 'dockflow'): string {
  return `${serializeSexpr(
    list(
      atom('kicad_symbol_lib'),
      list(atom('version'), atom(20231120)),
      list(atom('generator'), str(generator)),
      list(atom('generator_version'), str('9.0')),
      ...symbols.map((def) => symbolDefToSexpr(def)),
    ),
  )}\n`;
}

/* ------------------------------------------------------------------ */
/* .kicad_dru custom design rules                                      */
/* ------------------------------------------------------------------ */

export const DRU_CONSTRAINT_TYPES = [
  'clearance',
  'creepage',
  'hole_clearance',
  'hole_size',
  'edge_clearance',
  'courtyard_clearance',
  'silk_clearance',
  'text_height',
  'text_thickness',
  'track_width',
  'annular_width',
  'via_diameter',
  'via_hole',
  'diff_pair_gap',
  'diff_pair_uncoupled',
  'length',
  'skew',
  'physical_clearance',
  'physical_hole_clearance',
  'hole_to_hole',
  'min_resolved_spokes',
  'solder_mask_expansion',
  'solder_paste_abs_margin',
  'solder_paste_rel_margin',
  'zone_connection',
  'disallow',
] as const;

export interface DruConstraint {
  type: string;
  min?: string | undefined;
  opt?: string | undefined;
  max?: string | undefined;
  value?: string | undefined; // zone_connection / disallow payload
}

export interface DruRule {
  name: string;
  condition: string;
  constraints: DruConstraint[];
  severity?: 'error' | 'warning' | 'ignore' | undefined;
}

export interface DruFile {
  version: number;
  rules: DruRule[];
}

export function parseDesignRules(text: string): DruFile {
  const root = parseSexpr(`(dru ${text})`);
  const file: DruFile = { version: 1, rules: [] };
  for (const child of root.items.slice(1)) {
    const head = headOf(child);
    if (child.kind !== 'list' || !head) continue;
    if (head === 'version') file.version = num(child, 1, 1);
    else if (head === 'rule') {
      const rule: DruRule = {
        name: scalarAt(child, 1) ?? 'unnamed',
        condition: scalarAt(childList(child, 'condition') ?? child, 1) ?? '',
        constraints: [],
      };
      const severity = scalarAt(childList(child, 'severity') ?? child, 1);
      if (severity === 'error' || severity === 'warning' || severity === 'ignore') {
        rule.severity = severity;
      }
      for (const node of childLists(child, 'constraint')) {
        const constraint: DruConstraint = { type: scalarAt(node, 1) ?? '' };
        for (const bound of ['min', 'opt', 'max'] as const) {
          const boundNode = childList(node, bound);
          if (boundNode) constraint[bound] = scalarAt(boundNode, 1) ?? '';
        }
        const rest = node.items.slice(2).filter((i) => i.kind !== 'list');
        if (rest.length) constraint.value = rest.map((i) => i.value).join(' ');
        rule.constraints.push(constraint);
      }
      file.rules.push(rule);
    }
  }
  return file;
}

export function serializeDesignRules(file: DruFile): string {
  const lines = [`(version ${file.version})`, ''];
  for (const rule of file.rules) {
    lines.push(`(rule ${JSON.stringify(rule.name)}`);
    if (rule.condition) lines.push(`\t(condition ${JSON.stringify(rule.condition)})`);
    if (rule.severity) lines.push(`\t(severity ${rule.severity})`);
    for (const constraint of rule.constraints) {
      const bounds = (['min', 'opt', 'max'] as const)
        .filter((bound) => constraint[bound])
        .map((bound) => `(${bound} ${constraint[bound]})`)
        .join(' ');
      lines.push(
        `\t(constraint ${constraint.type}${bounds ? ` ${bounds}` : ''}${constraint.value ? ` ${constraint.value}` : ''})`,
      );
    }
    lines.push(')', '');
  }
  return lines.join('\n');
}

export interface DruValidation {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

const DIMENSION = /^-?\d+(?:\.\d+)?(?:mm|mil|in|um|nm)?$/;

export function validateDesignRules(file: DruFile): DruValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const names = new Set<string>();
  for (const rule of file.rules) {
    if (!rule.name.trim()) errors.push('Rule with empty name');
    if (names.has(rule.name)) errors.push(`Duplicate rule name "${rule.name}"`);
    names.add(rule.name);
    if (!rule.constraints.length) warnings.push(`Rule "${rule.name}" has no constraints`);
    for (const constraint of rule.constraints) {
      if (!(DRU_CONSTRAINT_TYPES as readonly string[]).includes(constraint.type)) {
        errors.push(`Rule "${rule.name}": unknown constraint type "${constraint.type}"`);
      }
      for (const bound of ['min', 'opt', 'max'] as const) {
        const value = constraint[bound];
        if (value && !DIMENSION.test(value)) {
          errors.push(
            `Rule "${rule.name}": ${constraint.type} ${bound} "${value}" is not a dimension`,
          );
        }
      }
      const toMm = (value?: string) => {
        if (!value) return undefined;
        const match = /^(-?[\d.]+)(mm|mil|in|um|nm)?$/.exec(value);
        if (!match) return undefined;
        const n = Number(match[1]);
        return match[2] === 'mil'
          ? n * 0.0254
          : match[2] === 'in'
            ? n * 25.4
            : match[2] === 'um'
              ? n / 1000
              : match[2] === 'nm'
                ? n / 1e6
                : n;
      };
      const min = toMm(constraint.min);
      const max = toMm(constraint.max);
      if (min !== undefined && max !== undefined && min > max) {
        errors.push(`Rule "${rule.name}": ${constraint.type} min exceeds max`);
      }
    }
  }
  return { ok: errors.length === 0, errors, warnings };
}

/* ------------------------------------------------------------------ */
/* .kicad_wks drawing sheet                                            */
/* ------------------------------------------------------------------ */

export interface WorksheetItem {
  kind: 'line' | 'rect' | 'tbtext' | 'polygon' | 'bitmap';
  name: string;
  start: [number, number];
  end: [number, number];
  text?: string | undefined;
  fontSize?: [number | undefined, number];
  bold?: boolean | undefined;
  italic?: boolean | undefined;
  justify?: string | undefined;
  repeat?: number | undefined;
  incrx?: number | undefined;
  incry?: number | undefined;
  comment: string;
  preserved: SExpr[];
}

export interface Worksheet {
  setup: Record<string, number>;
  items: WorksheetItem[];
}

export function parseWorksheet(text: string): Worksheet {
  const root = parseSexpr(text);
  if (headOf(root) !== 'page_layout') {
    throw new Error('Not a .kicad_wks file: root node must be page_layout');
  }
  const sheet: Worksheet = { setup: {}, items: [] };
  for (const child of root.items.slice(1)) {
    const head = headOf(child);
    if (child.kind !== 'list' || !head) continue;
    if (head === 'setup') {
      for (const entry of child.items.slice(1)) {
        if (entry.kind === 'list' && headOf(entry)) {
          sheet.setup[headOf(entry) as string] = num(entry, 1);
        }
      }
      continue;
    }
    if (!['line', 'rect', 'tbtext', 'polygon', 'bitmap'].includes(head)) continue;
    const item: WorksheetItem = {
      kind: head as WorksheetItem['kind'],
      name: childList(child, 'name') ? (scalarAt(childList(child, 'name') as SList, 1) ?? '') : '',
      start: point(childList(child, 'start') ?? childList(child, 'pos')),
      end: point(childList(child, 'end')),
      comment: childList(child, 'comment')
        ? (scalarAt(childList(child, 'comment') as SList, 1) ?? '')
        : '',
      preserved: [],
    };
    if (head === 'tbtext') {
      item.text = scalarAt(child, 1) ?? '';
      const font = childList(child, 'font');
      const size = font ? childList(font, 'size') : undefined;
      if (size) item.fontSize = [num(size, 1, 1.5), num(size, 2, 1.5)];
      if (font && childList(font, 'bold')) item.bold = true;
      if (font && childList(font, 'italic')) item.italic = true;
      item.justify = scalarAt(childList(child, 'justify') ?? child, 1) ?? undefined;
      const repeat = childList(child, 'repeat');
      if (repeat) item.repeat = num(repeat, 1);
      const incrx = childList(child, 'incrx');
      if (incrx) item.incrx = num(incrx, 1);
      const incry = childList(child, 'incry');
      if (incry) item.incry = num(incry, 1);
    }
    sheet.items.push(item);
  }
  return sheet;
}

export function serializeWorksheet(sheet: Worksheet): string {
  const xy = (head: string, p: [number, number]) =>
    list(atom(head), atom(formatNumber(p[0])), atom(formatNumber(p[1])));
  const itemNode = (item: WorksheetItem): SList => {
    const name = item.name ? [list(atom('name'), str(item.name))] : [];
    const comment = item.comment ? [list(atom('comment'), str(item.comment))] : [];
    if (item.kind === 'tbtext') {
      return list(
        atom('tbtext'),
        str(item.text ?? ''),
        ...name,
        xy('pos', item.start),
        ...(item.repeat ? [list(atom('repeat'), atom(item.repeat))] : []),
        ...(item.incrx ? [list(atom('incrx'), atom(formatNumber(item.incrx)))] : []),
        ...(item.incry ? [list(atom('incry'), atom(formatNumber(item.incry)))] : []),
        list(
          atom('font'),
          ...(item.fontSize
            ? [
                list(
                  atom('size'),
                  atom(formatNumber(item.fontSize[0] ?? 0)),
                  atom(formatNumber(item.fontSize[1] ?? 0)),
                ),
              ]
            : []),
          ...(item.bold ? [list(atom('bold'))] : []),
          ...(item.italic ? [list(atom('italic'))] : []),
        ),
        ...(item.justify ? [list(atom('justify'), atom(item.justify))] : []),
        ...comment,
      );
    }
    return list(atom(item.kind), ...name, xy('start', item.start), xy('end', item.end), ...comment);
  };
  return `${serializeSexpr(
    list(
      atom('page_layout'),
      list(
        atom('setup'),
        ...Object.entries(sheet.setup).map(([key, value]) =>
          list(atom(key), atom(formatNumber(value))),
        ),
      ),
      ...sheet.items.map(itemNode),
    ),
  )}\n`;
}

/** Default KiCad-style drawing sheet: border + title block fields. */
export function defaultWorksheet(): Worksheet {
  const tb = (text: string, x: number, y: number, justify = 'left'): WorksheetItem => ({
    kind: 'tbtext',
    name: '',
    start: [x, y],
    end: [0, 0],
    text,
    fontSize: [1.5, 1.5],
    justify,
    comment: '',
    preserved: [],
  });
  return {
    setup: {
      textsize: 1.5,
      linewidth: 0.15,
      textlinewidth: 0.15,
      left_margin: 10,
      right_margin: 10,
      top_margin: 10,
      bottom_margin: 10,
    },
    items: [
      { kind: 'rect', name: '', start: [0, 0], end: [0, 0], comment: 'page border', preserved: [] },
      tb('${TITLE}', 110, 7),
      tb('${REVISION}', 30, 7),
      tb('${DATE}', 60, 7),
      tb('${COMPANY}', 110, 17),
      tb('${SHEETPATH}', 60, 17),
      tb('Sheet: ${SHEET}/${#}', 30, 17),
    ],
  };
}

/* ------------------------------------------------------------------ */
/* Paper + title block                                                 */
/* ------------------------------------------------------------------ */

export const PAPER_SIZES: Record<string, [number, number]> = {
  A5: [210, 148.5],
  A4: [297, 210],
  A3: [420, 297],
  A2: [594, 420],
  A1: [841, 594],
  A0: [1189, 841],
  Letter: [279.4, 215.9],
  Legal: [355.6, 215.9],
  Tabloid: [431.8, 279.4],
};

export interface TitleBlock {
  paper: string;
  portrait: boolean;
  title: string;
  date: string;
  revision: string;
  company: string;
  comments: string[];
}

/** Parse `(paper ...)` + `(title_block ...)` nodes from a sheet/board text. */
export function parseTitleBlock(text: string): TitleBlock {
  const root = parseSexpr(text);
  const paper = childList(root, 'paper');
  const block = childList(root, 'title_block');
  const field = (head: string) =>
    block ? (scalarAt(childList(block, head) ?? block, 1) ?? '') : '';
  const comments: string[] = [];
  if (block) {
    for (const comment of childLists(block, 'comment')) {
      const index = num(comment, 1, comments.length + 1) - 1;
      while (comments.length < index) comments.push('');
      comments[index] = scalarAt(comment, 2) ?? '';
    }
  }
  return {
    paper: (paper && scalarAt(paper, 1)) || 'A4',
    portrait: paper?.items.some((i) => i.kind === 'atom' && i.value === 'portrait') ?? false,
    title: field('title'),
    date: field('date'),
    revision: field('rev'),
    company: field('company'),
    comments,
  };
}

export function serializeTitleBlock(block: TitleBlock): string {
  const paper = list(
    atom('paper'),
    str(block.paper),
    ...(block.portrait ? [atom('portrait')] : []),
  );
  const titleBlock = list(
    atom('title_block'),
    ...(block.title ? [list(atom('title'), str(block.title))] : []),
    ...(block.date ? [list(atom('date'), str(block.date))] : []),
    ...(block.revision ? [list(atom('rev'), str(block.revision))] : []),
    ...(block.company ? [list(atom('company'), str(block.company))] : []),
    ...block.comments.flatMap((comment, index) =>
      comment ? [list(atom('comment'), atom(index + 1), str(comment))] : [],
    ),
  );
  return `${serializeSexpr(paper)}\n${serializeSexpr(titleBlock)}\n`;
}

export function paperDimensions(paper: string, portrait = false): [number, number] {
  const size = PAPER_SIZES[paper] ?? PAPER_SIZES.A4;
  return portrait ? [size[1], size[0]] : size;
}
