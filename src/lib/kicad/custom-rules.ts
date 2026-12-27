/**
 * Custom design rules (`.kicad_dru`, slice 35,
 * docs/plans/kicad-custom-rules.md): parser with line/column errors,
 * canonical serializer, condition language over item descriptors,
 * constraint catalogue, file-order resolution with provenance, and
 * board item descriptors for DRC/tester. Pure; the server exposes it
 * as `kicad.setup.customRules*` (auto-MCP) and `runDrcFull` enforces
 * the resolved constraints.
 */

import { type Board, netName, padLayer, padPosition } from './board';
import { type BoardDesignSetup, resolveNetClass } from './board-setup';

export type CustomConstraintKind =
  | 'clearance'
  | 'creepage'
  | 'track_width'
  | 'via_diameter'
  | 'via_count'
  | 'hole_size'
  | 'hole_clearance'
  | 'edge_clearance'
  | 'silk_clearance'
  | 'courtyard_clearance'
  | 'diff_pair_gap'
  | 'length'
  | 'skew'
  | 'zone_connection';

export interface CustomConstraint {
  kind: CustomConstraintKind;
  min?: number | undefined;
  opt?: number | undefined;
  max?: number | undefined;
  /** Enum value for `zone_connection`. */
  value?: string | undefined;
}

export interface CustomRule {
  name: string;
  condition: string;
  constraints: CustomConstraint[];
  line: number;
}

export interface CustomRuleError {
  line: number;
  column: number;
  message: string;
}

export interface ParsedCustomRules {
  version: number;
  rules: CustomRule[];
  errors: CustomRuleError[];
}

export interface ConstraintSpec {
  kind: CustomConstraintKind;
  shape: 'length' | 'count' | 'enum';
  description: string;
  enumValues?: string[] | undefined;
}

export const CUSTOM_RULE_CONSTRAINTS: ConstraintSpec[] = [
  { kind: 'clearance', shape: 'length', description: 'Minimum copper-to-copper clearance' },
  { kind: 'creepage', shape: 'length', description: 'Minimum surface creepage distance' },
  { kind: 'track_width', shape: 'length', description: 'Track width min/opt/max' },
  { kind: 'via_diameter', shape: 'length', description: 'Via diameter min/max' },
  { kind: 'via_count', shape: 'count', description: 'Maximum vias on the net' },
  { kind: 'hole_size', shape: 'length', description: 'Drill hole size min/max' },
  { kind: 'hole_clearance', shape: 'length', description: 'Hole-to-copper clearance' },
  { kind: 'edge_clearance', shape: 'length', description: 'Copper-to-board-edge clearance' },
  { kind: 'silk_clearance', shape: 'length', description: 'Silkscreen-to-copper clearance' },
  { kind: 'courtyard_clearance', shape: 'length', description: 'Courtyard-to-courtyard clearance' },
  { kind: 'diff_pair_gap', shape: 'length', description: 'Differential pair gap min/opt/max' },
  { kind: 'length', shape: 'length', description: 'Net length min/opt/max' },
  { kind: 'skew', shape: 'length', description: 'Maximum differential pair skew' },
  {
    kind: 'zone_connection',
    shape: 'enum',
    description: 'Zone pad connection style',
    enumValues: ['solid', 'thermal', 'none', 'thru-hole-thermal'],
  },
];

export const CONDITION_PROPERTIES = [
  'Net',
  'NetClass',
  'Layer',
  'Type',
  'Reference',
  'Value',
  'Width',
  'Hole_Size',
  'Diameter',
] as const;

export const CONDITION_FUNCTIONS = [
  'inNetClass',
  'existsOnLayer',
  'memberOf',
  'intersectsCourtyard',
  'intersectsArea',
] as const;

export const CUSTOM_RULES_EXAMPLE = `(version 1)
(rule "HV clearance"
  (condition "A.NetClass == 'HV' && B.NetClass == 'LV'")
  (constraint clearance (min 1mm))
  (constraint creepage (min 2mm)))
(rule "wide power tracks"
  (condition "A.NetClass == 'Power' && A.Type == 'track'")
  (constraint track_width (min 0.5mm) (opt 0.8mm)))
`;

export type RuleItemType =
  'track' | 'via' | 'pad' | 'zone' | 'footprint' | 'graphic' | 'text' | 'hole';

export interface RuleItem {
  type: RuleItemType;
  net: string;
  netClass: string;
  layer: string;
  reference: string;
  value: string;
  widthMm: number;
  holeMm: number;
  diameterMm: number;
  x: number;
  y: number;
}

export const emptyRuleItem = (patch: Partial<RuleItem> = {}): RuleItem => ({
  type: 'track',
  net: '',
  netClass: 'Default',
  layer: 'F.Cu',
  reference: '',
  value: '',
  widthMm: 0,
  holeMm: 0,
  diameterMm: 0,
  x: 0,
  y: 0,
  ...patch,
});

/* ---------------- .kicad_dru text parsing ---------------- */

interface Token {
  kind: 'open' | 'close' | 'atom' | 'string';
  value: string;
  line: number;
  column: number;
}

function tokenizeDru(text: string): { tokens: Token[]; errors: CustomRuleError[] } {
  const tokens: Token[] = [];
  const errors: CustomRuleError[] = [];
  let line = 1;
  let column = 1;
  let i = 0;
  const advance = (count: number) => {
    for (let n = 0; n < count; n++) {
      if (text[i] === '\n') {
        line++;
        column = 1;
      } else column++;
      i++;
    }
  };
  while (i < text.length) {
    const ch = text[i] as string;
    if (/\s/.test(ch)) {
      advance(1);
      continue;
    }
    if (ch === '#') {
      while (i < text.length && text[i] !== '\n') advance(1);
      continue;
    }
    if (ch === '(' || ch === ')') {
      tokens.push({ kind: ch === '(' ? 'open' : 'close', value: ch, line, column });
      advance(1);
      continue;
    }
    if (ch === '"') {
      const startLine = line;
      const startColumn = column;
      advance(1);
      let value = '';
      let closed = false;
      while (i < text.length) {
        const c = text[i] as string;
        if (c === '\\' && i + 1 < text.length) {
          value += text[i + 1];
          advance(2);
        } else if (c === '"') {
          closed = true;
          advance(1);
          break;
        } else {
          value += c;
          advance(1);
        }
      }
      if (!closed)
        errors.push({ line: startLine, column: startColumn, message: 'Unclosed string' });
      tokens.push({ kind: 'string', value, line: startLine, column: startColumn });
      continue;
    }
    const startLine = line;
    const startColumn = column;
    let value = '';
    while (i < text.length && !/[\s()#"]/.test(text[i] as string)) {
      value += text[i];
      advance(1);
    }
    tokens.push({ kind: 'atom', value, line: startLine, column: startColumn });
  }
  return { tokens, errors };
}

interface DruNode {
  head: string;
  args: Array<string | DruNode>;
  line: number;
  column: number;
}

function parseDruNodes(tokens: Token[], errors: CustomRuleError[]): DruNode[] {
  let pos = 0;
  const parseNode = (): DruNode | null => {
    const open = tokens[pos];
    if (!open || open.kind !== 'open') return null;
    pos++;
    const head = tokens[pos];
    if (!head || head.kind !== 'atom') {
      errors.push({
        line: open.line,
        column: open.column,
        message: 'Expected a keyword after (',
      });
      return null;
    }
    pos++;
    const node: DruNode = { head: head.value, args: [], line: open.line, column: open.column };
    for (;;) {
      const token = tokens[pos];
      if (!token) {
        errors.push({
          line: open.line,
          column: open.column,
          message: `Unclosed (${node.head} …)`,
        });
        return node;
      }
      if (token.kind === 'close') {
        pos++;
        return node;
      }
      if (token.kind === 'open') {
        const child = parseNode();
        if (child) node.args.push(child);
        else pos++;
      } else {
        node.args.push(token.value);
        pos++;
      }
    }
  };
  const nodes: DruNode[] = [];
  while (pos < tokens.length) {
    const token = tokens[pos] as Token;
    if (token.kind === 'open') {
      const node = parseNode();
      if (node) nodes.push(node);
    } else {
      errors.push({
        line: token.line,
        column: token.column,
        message: `Unexpected "${token.value}" outside a rule`,
      });
      pos++;
    }
  }
  return nodes;
}

const LENGTH_RE = /^(-?\d+(?:\.\d+)?)(mm|mil|in)?$/i;

export function parseRuleLength(text: string): number | null {
  const match = LENGTH_RE.exec(text.trim());
  if (!match) return null;
  const value = Number(match[1]);
  const unit = (match[2] ?? 'mm').toLowerCase();
  if (unit === 'mil') return value * 0.0254;
  if (unit === 'in') return value * 25.4;
  return value;
}

function parseConstraint(node: DruNode, errors: CustomRuleError[]): CustomConstraint | null {
  const kindText = node.args.find((arg): arg is string => typeof arg === 'string');
  const spec = CUSTOM_RULE_CONSTRAINTS.find((entry) => entry.kind === kindText);
  if (!spec) {
    errors.push({
      line: node.line,
      column: node.column,
      message: `Unknown constraint "${kindText ?? ''}" (known: ${CUSTOM_RULE_CONSTRAINTS.map((entry) => entry.kind).join(', ')})`,
    });
    return null;
  }
  const constraint: CustomConstraint = { kind: spec.kind };
  for (const arg of node.args) {
    if (typeof arg === 'string') {
      if (spec.shape === 'enum') constraint.value = arg;
      continue;
    }
    if (!['min', 'opt', 'max'].includes(arg.head)) {
      errors.push({
        line: arg.line,
        column: arg.column,
        message: `Unknown constraint bound "${arg.head}" (use min/opt/max)`,
      });
      continue;
    }
    const raw = arg.args.find((entry): entry is string => typeof entry === 'string');
    const value = raw === undefined ? null : parseRuleLength(raw);
    if (value === null || value < 0) {
      errors.push({
        line: arg.line,
        column: arg.column,
        message: `Bad ${spec.kind} ${arg.head} value "${raw ?? ''}" (use e.g. 0.5mm, 20mil)`,
      });
      continue;
    }
    constraint[arg.head as 'min' | 'opt' | 'max'] =
      spec.shape === 'count' ? Math.round(value) : value;
  }
  if (spec.shape === 'enum') {
    if (!constraint.value || !(spec.enumValues ?? []).includes(constraint.value)) {
      errors.push({
        line: node.line,
        column: node.column,
        message: `${spec.kind} needs one of ${(spec.enumValues ?? []).join('/')}`,
      });
      return null;
    }
  } else if (
    constraint.min === undefined &&
    constraint.opt === undefined &&
    constraint.max === undefined
  ) {
    errors.push({
      line: node.line,
      column: node.column,
      message: `${spec.kind} needs a (min …), (opt …) or (max …) bound`,
    });
    return null;
  }
  if (
    constraint.min !== undefined &&
    constraint.max !== undefined &&
    constraint.min > constraint.max
  ) {
    errors.push({
      line: node.line,
      column: node.column,
      message: `${spec.kind} min ${constraint.min} exceeds max ${constraint.max}`,
    });
    return null;
  }
  return constraint;
}

export function parseCustomRules(text: string): ParsedCustomRules {
  const { tokens, errors } = tokenizeDru(text);
  const nodes = parseDruNodes(tokens, errors);
  let version = 1;
  const rules: CustomRule[] = [];
  const names = new Set<string>();
  for (const node of nodes) {
    if (node.head === 'version') {
      const raw = node.args.find((arg): arg is string => typeof arg === 'string');
      version = Number(raw) || 1;
      if (version !== 1)
        errors.push({
          line: node.line,
          column: node.column,
          message: `Unsupported .kicad_dru version ${raw ?? ''} (expected 1)`,
        });
      continue;
    }
    if (node.head !== 'rule') {
      errors.push({
        line: node.line,
        column: node.column,
        message: `Unknown top-level form "${node.head}" (expected version or rule)`,
      });
      continue;
    }
    const name = node.args.find((arg): arg is string => typeof arg === 'string') ?? '';
    if (!name)
      errors.push({ line: node.line, column: node.column, message: 'Rule needs a quoted name' });
    if (name && names.has(name))
      errors.push({ line: node.line, column: node.column, message: `Duplicate rule "${name}"` });
    names.add(name);
    let condition = '';
    const constraints: CustomConstraint[] = [];
    for (const arg of node.args) {
      if (typeof arg === 'string') continue;
      if (arg.head === 'condition') {
        condition = arg.args.find((entry): entry is string => typeof entry === 'string') ?? '';
        const check = compileCondition(condition);
        for (const message of check.errors)
          errors.push({
            line: arg.line,
            column: arg.column,
            message: `Rule "${name}": ${message}`,
          });
      } else if (arg.head === 'constraint') {
        const constraint = parseConstraint(arg, errors);
        if (constraint) constraints.push(constraint);
      } else {
        errors.push({
          line: arg.line,
          column: arg.column,
          message: `Unknown rule form "${arg.head}" (expected condition or constraint)`,
        });
      }
    }
    if (!condition)
      errors.push({
        line: node.line,
        column: node.column,
        message: `Rule "${name}" needs a (condition "…")`,
      });
    if (constraints.length === 0)
      errors.push({
        line: node.line,
        column: node.column,
        message: `Rule "${name}" needs at least one (constraint …)`,
      });
    if (name && condition && constraints.length > 0)
      rules.push({ name, condition, constraints, line: node.line });
  }
  return { version, rules, errors };
}

const formatMm = (value: number) => `${Number(value.toFixed(4))}mm`;

export function serializeCustomRules(rules: CustomRule[]): string {
  const lines = ['(version 1)'];
  for (const rule of rules) {
    lines.push(`(rule "${rule.name.replace(/"/g, '\\"')}"`);
    lines.push(`  (condition "${rule.condition.replace(/"/g, '\\"')}")`);
    for (const constraint of rule.constraints) {
      if (constraint.value !== undefined) {
        lines.push(`  (constraint ${constraint.kind} ${constraint.value})`);
        continue;
      }
      const bounds = (['min', 'opt', 'max'] as const)
        .filter((bound) => constraint[bound] !== undefined)
        .map(
          (bound) =>
            `(${bound} ${constraint.kind === 'via_count' ? constraint[bound] : formatMm(constraint[bound] as number)})`,
        )
        .join(' ');
      lines.push(`  (constraint ${constraint.kind} ${bounds})`);
    }
    lines[lines.length - 1] += ')';
  }
  return `${lines.join('\n')}\n`;
}

/* ---------------- condition language ---------------- */

type ConditionNode =
  | { kind: 'or' | 'and'; left: ConditionNode; right: ConditionNode }
  | { kind: 'not'; inner: ConditionNode }
  | {
      kind: 'compare';
      side: 'A' | 'B';
      property: string;
      op: string;
      literal: string | number;
    }
  | { kind: 'call'; side: 'A' | 'B'; fn: string; arg: string };

const NUMERIC_PROPERTIES = new Set(['Width', 'Hole_Size', 'Diameter']);

export function compileCondition(text: string): {
  ast: ConditionNode | null;
  errors: string[];
} {
  const errors: string[] = [];
  const tokens: string[] = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i] as string;
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === "'" || ch === '"') {
      const end = text.indexOf(ch, i + 1);
      if (end === -1) {
        errors.push(`Unclosed string in condition "${text}"`);
        break;
      }
      tokens.push(`'${text.slice(i + 1, end)}'`);
      i = end + 1;
      continue;
    }
    const two = text.slice(i, i + 2);
    if (['&&', '||', '==', '!=', '<=', '>='].includes(two)) {
      tokens.push(two);
      i += 2;
      continue;
    }
    if ('()<>!,.'.includes(ch)) {
      tokens.push(ch);
      i++;
      continue;
    }
    const word = /^[A-Za-z_][A-Za-z0-9_]*/.exec(text.slice(i));
    if (word) {
      tokens.push(word[0]);
      i += word[0].length;
      continue;
    }
    const number = /^-?\d+(?:\.\d+)?(?:mm|mil|in)?/.exec(text.slice(i));
    if (number) {
      tokens.push(number[0]);
      i += number[0].length;
      continue;
    }
    errors.push(`Unexpected character "${ch}" in condition`);
    i++;
  }
  let pos = 0;
  const peek = () => tokens[pos];
  const take = (expected?: string): string | undefined => {
    const token = tokens[pos];
    if (expected !== undefined && token !== expected) return undefined;
    pos++;
    return token;
  };
  const parsePrimary = (): ConditionNode | null => {
    if (take('(')) {
      const inner = parseOr();
      if (!take(')')) errors.push('Missing ) in condition');
      return inner;
    }
    if (take('!')) {
      const inner = parsePrimary();
      return inner ? { kind: 'not', inner } : null;
    }
    const side = take();
    if (side !== 'A' && side !== 'B') {
      errors.push(`Condition must start with A. or B. (got "${side ?? 'end'}")`);
      return null;
    }
    if (!take('.')) {
      errors.push(`Expected . after ${side} in condition`);
      return null;
    }
    const member = take();
    if (!member) {
      errors.push(`Expected property or function after ${side}.`);
      return null;
    }
    if (take('(')) {
      const argToken = take();
      if (!take(')')) errors.push(`Missing ) after ${side}.${member}(…)`);
      if (!(CONDITION_FUNCTIONS as readonly string[]).includes(member))
        errors.push(
          `Unknown condition function ${side}.${member} (known: ${CONDITION_FUNCTIONS.join(', ')})`,
        );
      const arg =
        argToken?.startsWith("'") && argToken.endsWith("'")
          ? argToken.slice(1, -1)
          : (argToken ?? '');
      return { kind: 'call', side, fn: member, arg };
    }
    if (!(CONDITION_PROPERTIES as readonly string[]).includes(member))
      errors.push(
        `Unknown condition property ${side}.${member} (known: ${CONDITION_PROPERTIES.join(', ')})`,
      );
    const op = take();
    if (!op || !['==', '!=', '<', '<=', '>', '>='].includes(op)) {
      errors.push(`Expected comparison after ${side}.${member} (got "${op ?? 'end'}")`);
      return null;
    }
    const literalToken = take();
    if (literalToken === undefined) {
      errors.push(`Missing value after ${side}.${member} ${op}`);
      return null;
    }
    let literal: string | number;
    if (literalToken.startsWith("'")) literal = literalToken.slice(1, -1);
    else {
      const parsed = parseRuleLength(literalToken);
      if (parsed === null) {
        errors.push(`Bad condition value "${literalToken}"`);
        return null;
      }
      literal = parsed;
    }
    if (NUMERIC_PROPERTIES.has(member) && typeof literal !== 'number')
      errors.push(`${side}.${member} compares against a number (e.g. 0.5mm)`);
    if (!NUMERIC_PROPERTIES.has(member) && typeof literal !== 'string')
      errors.push(`${side}.${member} compares against a quoted string`);
    return { kind: 'compare', side, property: member, op, literal };
  };
  const parseAnd = (): ConditionNode | null => {
    let left = parsePrimary();
    while (left && take('&&')) {
      const right = parsePrimary();
      if (!right) return left;
      left = { kind: 'and', left, right };
    }
    return left;
  };
  const parseOr = (): ConditionNode | null => {
    let left = parseAnd();
    while (left && take('||')) {
      const right = parseAnd();
      if (!right) return left;
      left = { kind: 'or', left, right };
    }
    return left;
  };
  const ast = text.trim() ? parseOr() : null;
  if (!text.trim()) errors.push('Empty condition');
  if (pos < tokens.length) errors.push(`Trailing "${tokens[pos]}" in condition`);
  return { ast: errors.length === 0 ? ast : null, errors };
}

function propertyValue(item: RuleItem, property: string): string | number {
  switch (property) {
    case 'Net':
      return item.net;
    case 'NetClass':
      return item.netClass;
    case 'Layer':
      return item.layer;
    case 'Type':
      return item.type;
    case 'Reference':
      return item.reference;
    case 'Value':
      return item.value;
    case 'Width':
      return item.widthMm;
    case 'Hole_Size':
      return item.holeMm;
    case 'Diameter':
      return item.diameterMm;
    default:
      return '';
  }
}

function evaluateNode(
  node: ConditionNode,
  a: RuleItem,
  b: RuleItem | undefined,
  board: Board | undefined,
): boolean {
  switch (node.kind) {
    case 'or':
      return evaluateNode(node.left, a, b, board) || evaluateNode(node.right, a, b, board);
    case 'and':
      return evaluateNode(node.left, a, b, board) && evaluateNode(node.right, a, b, board);
    case 'not':
      return !evaluateNode(node.inner, a, b, board);
    case 'compare': {
      const item = node.side === 'A' ? a : b;
      if (!item) return false;
      const value = propertyValue(item, node.property);
      if (typeof value === 'number' && typeof node.literal === 'number') {
        switch (node.op) {
          case '==':
            return Math.abs(value - node.literal) < 1e-9;
          case '!=':
            return Math.abs(value - node.literal) >= 1e-9;
          case '<':
            return value < node.literal;
          case '<=':
            return value <= node.literal;
          case '>':
            return value > node.literal;
          default:
            return value >= node.literal;
        }
      }
      const equal = String(value).toLowerCase() === String(node.literal).toLowerCase();
      return node.op === '!=' ? !equal : equal;
    }
    case 'call': {
      const item = node.side === 'A' ? a : b;
      if (!item) return false;
      switch (node.fn) {
        case 'inNetClass':
          return item.netClass.toLowerCase() === node.arg.toLowerCase();
        case 'existsOnLayer':
          return item.layer === node.arg || item.type === 'via' || item.type === 'pad';
        case 'memberOf':
          return item.reference.toLowerCase().startsWith(node.arg.toLowerCase());
        case 'intersectsCourtyard': {
          if (!board) return item.reference === node.arg;
          const target = board.footprints.find((fp) => fp.reference === node.arg);
          if (!target) return false;
          return (
            Math.abs(item.x - target.x) <= target.courtyardWidth / 2 &&
            Math.abs(item.y - target.y) <= target.courtyardHeight / 2
          );
        }
        case 'intersectsArea': {
          if (!board) return false;
          return board.zones.some(
            (zone) =>
              (zone.name ?? '').toLowerCase() === node.arg.toLowerCase() &&
              zone.polygon.length > 0 &&
              item.x >= Math.min(...zone.polygon.map((point) => point[0])) &&
              item.x <= Math.max(...zone.polygon.map((point) => point[0])) &&
              item.y >= Math.min(...zone.polygon.map((point) => point[1])) &&
              item.y <= Math.max(...zone.polygon.map((point) => point[1])),
          );
        }
        default:
          return false;
      }
    }
  }
}

export function conditionMatches(
  condition: string,
  a: RuleItem,
  b?: RuleItem,
  board?: Board,
): boolean {
  const { ast } = compileCondition(condition);
  return ast ? evaluateNode(ast, a, b, board) : false;
}

/* ---------------- resolution ---------------- */

export interface ResolvedConstraint extends CustomConstraint {
  rule: string;
}

export interface RuleResolution {
  matching: string[];
  constraints: Partial<Record<CustomConstraintKind, ResolvedConstraint>>;
}

export function resolveCustomConstraints(
  rules: CustomRule[],
  a: RuleItem,
  b?: RuleItem,
  board?: Board,
): RuleResolution {
  const matching: string[] = [];
  const constraints: RuleResolution['constraints'] = {};
  for (const rule of rules) {
    if (!conditionMatches(rule.condition, a, b, board)) continue;
    matching.push(rule.name);
    for (const constraint of rule.constraints) {
      const previous = constraints[constraint.kind];
      constraints[constraint.kind] = {
        ...previous,
        ...Object.fromEntries(
          Object.entries(constraint).filter(([, value]) => value !== undefined),
        ),
        kind: constraint.kind,
        rule: rule.name,
      } as ResolvedConstraint;
    }
  }
  return { matching, constraints };
}

/** Effective pair clearance: global/net-class floor raised by custom rules. */
export function customClearanceMm(
  rules: CustomRule[],
  a: RuleItem,
  b: RuleItem,
  floorMm: number,
  board?: Board,
): { clearanceMm: number; creepageMm: number; rule: string | null } {
  const resolved = resolveCustomConstraints(rules, a, b, board);
  const clearance = resolved.constraints.clearance;
  const creepage = resolved.constraints.creepage;
  const clearanceMm = Math.max(floorMm, clearance?.min ?? 0);
  const creepageMm = Math.max(clearanceMm, creepage?.min ?? 0);
  return {
    clearanceMm,
    creepageMm,
    rule:
      creepage?.min !== undefined && creepageMm > clearanceMm
        ? creepage.rule
        : (clearance?.rule ?? null),
  };
}

/* ---------------- board item descriptors ---------------- */

export function boardRuleItems(
  board: Board,
  setup: BoardDesignSetup,
): Array<{ item: RuleItem; label: string }> {
  const items: Array<{ item: RuleItem; label: string }> = [];
  const netClassOf = (netId: number) => resolveNetClass(setup, netName(board, netId)).name;
  for (const track of board.tracks)
    items.push({
      label: `track ${netName(board, track.netId)}`,
      item: emptyRuleItem({
        type: 'track',
        net: netName(board, track.netId),
        netClass: netClassOf(track.netId),
        layer: track.layer,
        widthMm: track.width,
        x: track.start[0],
        y: track.start[1],
      }),
    });
  for (const via of board.vias)
    items.push({
      label: `via ${netName(board, via.netId)}`,
      item: emptyRuleItem({
        type: 'via',
        net: netName(board, via.netId),
        netClass: netClassOf(via.netId),
        layer: via.layers[0],
        holeMm: via.drill,
        diameterMm: via.size,
        x: via.x,
        y: via.y,
      }),
    });
  for (const footprint of board.footprints) {
    items.push({
      label: `footprint ${footprint.reference}`,
      item: emptyRuleItem({
        type: 'footprint',
        layer: footprint.layer,
        reference: footprint.reference,
        value: footprint.value,
        x: footprint.x,
        y: footprint.y,
      }),
    });
    for (const pad of footprint.pads) {
      const [x, y] = padPosition(footprint, pad);
      items.push({
        label: `pad ${footprint.reference}.${pad.number}`,
        item: emptyRuleItem({
          type: pad.drill ? 'hole' : 'pad',
          net: netName(board, pad.netId),
          netClass: netClassOf(pad.netId),
          layer: padLayer(footprint, pad),
          reference: footprint.reference,
          value: footprint.value,
          widthMm: Math.max(pad.width, pad.height),
          holeMm: pad.drill ?? 0,
          diameterMm: Math.min(pad.width, pad.height),
          x,
          y,
        }),
      });
    }
  }
  for (const zone of board.zones)
    items.push({
      label: `zone ${zone.name ?? netName(board, zone.netId)}`,
      item: emptyRuleItem({
        type: 'zone',
        net: netName(board, zone.netId),
        netClass: netClassOf(zone.netId),
        layer: zone.layer,
        x: zone.polygon[0]?.[0] ?? 0,
        y: zone.polygon[0]?.[1] ?? 0,
      }),
    });
  for (const graphic of board.graphics)
    items.push({
      label: `${graphic.kind} ${graphic.layer}`,
      item: emptyRuleItem({
        type: graphic.kind === 'text' ? 'text' : 'graphic',
        layer: graphic.layer,
        value: graphic.text ?? '',
        widthMm: graphic.width,
        x: graphic.start[0],
        y: graphic.start[1],
      }),
    });
  return items;
}
