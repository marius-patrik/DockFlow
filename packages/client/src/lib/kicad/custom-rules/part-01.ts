import { compileCondition } from './part-02';

export type CustomConstraintKind =
  | 'clearance'
  | 'creepage'
  | 'track_width'
  | 'via_diameter'
  | 'via_hole'
  | 'via_count'
  | 'hole_size'
  | 'hole_clearance'
  | 'edge_clearance'
  | 'silk_clearance'
  | 'courtyard_clearance'
  | 'diff_pair_gap'
  | 'diff_pair_uncoupled'
  | 'length'
  | 'skew'
  | 'zone_connection'
  | 'annular_width'
  | 'hole_to_hole'
  | 'physical_clearance'
  | 'physical_hole_clearance'
  | 'text_height'
  | 'text_thickness'
  | 'thermal_relief_gap'
  | 'thermal_spoke_width'
  | 'min_resolved_spokes'
  | 'disallow'
  | 'track_angle'
  | 'track_segment_length';

export interface CustomConstraint {
  kind: CustomConstraintKind;
  min?: number | undefined;
  opt?: number | undefined;
  max?: number | undefined;
  /** Enum value for `zone_connection`; space-joined item kinds for `disallow`. */
  value?: string | undefined;
}

export type CustomRuleSeverity = 'error' | 'warning' | 'ignore';

export interface CustomRule {
  name: string;
  condition: string;
  constraints: CustomConstraint[];
  line: number;
  /** `(layer "F.Cu" …)` scope: rule only applies on these layers. */
  layers?: string[] | undefined;
  /** `(severity error|warning|ignore)`; default error. */
  severity?: CustomRuleSeverity | undefined;
}

export const DISALLOW_KINDS = [
  'track',
  'via',
  'pad',
  'zone',
  'text',
  'graphic',
  'hole',
  'footprint',
] as const;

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
  shape: 'length' | 'count' | 'enum' | 'disallow' | 'angle';
  description: string;
  enumValues?: string[] | undefined;
}

export const CUSTOM_RULE_CONSTRAINTS: ConstraintSpec[] = [
  { kind: 'clearance', shape: 'length', description: 'Minimum copper-to-copper clearance' },
  { kind: 'creepage', shape: 'length', description: 'Minimum surface creepage distance' },
  { kind: 'track_width', shape: 'length', description: 'Track width min/opt/max' },
  { kind: 'via_diameter', shape: 'length', description: 'Via diameter min/max' },
  { kind: 'via_hole', shape: 'length', description: 'Via drill hole size min/max (vias only)' },
  { kind: 'via_count', shape: 'count', description: 'Maximum vias on the net' },
  { kind: 'hole_size', shape: 'length', description: 'Drill hole size min/max' },
  { kind: 'hole_clearance', shape: 'length', description: 'Hole-to-copper clearance' },
  { kind: 'edge_clearance', shape: 'length', description: 'Copper-to-board-edge clearance' },
  { kind: 'silk_clearance', shape: 'length', description: 'Silkscreen-to-copper clearance' },
  { kind: 'courtyard_clearance', shape: 'length', description: 'Courtyard-to-courtyard clearance' },
  { kind: 'diff_pair_gap', shape: 'length', description: 'Differential pair gap min/opt/max' },
  {
    kind: 'diff_pair_uncoupled',
    shape: 'length',
    description: 'Maximum uncoupled length of a differential pair side',
  },
  { kind: 'length', shape: 'length', description: 'Net length min/opt/max' },
  { kind: 'skew', shape: 'length', description: 'Maximum differential pair skew' },
  { kind: 'annular_width', shape: 'length', description: 'Via/pad annular ring width min/max' },
  { kind: 'hole_to_hole', shape: 'length', description: 'Drill edge to drill edge clearance' },
  {
    kind: 'physical_clearance',
    shape: 'length',
    description: 'Copper clearance regardless of net (same-net included)',
  },
  {
    kind: 'physical_hole_clearance',
    shape: 'length',
    description: 'Hole-to-copper clearance regardless of net',
  },
  { kind: 'text_height', shape: 'length', description: 'Board text height min/max' },
  { kind: 'text_thickness', shape: 'length', description: 'Board text stroke thickness min/max' },
  { kind: 'thermal_relief_gap', shape: 'length', description: 'Zone thermal relief gap min/max' },
  {
    kind: 'thermal_spoke_width',
    shape: 'length',
    description: 'Zone thermal spoke (bridge) width min/max',
  },
  {
    kind: 'min_resolved_spokes',
    shape: 'count',
    description: 'Minimum resolved thermal spokes on a zone connection',
  },
  {
    kind: 'disallow',
    shape: 'disallow',
    description: 'Item kinds forbidden where the condition matches',
    enumValues: [...DISALLOW_KINDS],
  },
  {
    kind: 'zone_connection',
    shape: 'enum',
    description: 'Zone pad connection style',
    enumValues: ['solid', 'thermal', 'none', 'thru-hole-thermal'],
  },
  {
    kind: 'track_angle',
    shape: 'angle',
    description:
      'Angle in degrees between connected track segments (straight = 180, right angle = 90), min/max',
  },
  {
    kind: 'track_segment_length',
    shape: 'length',
    description: 'Individual track segment length min/max',
  },
];

export const CONDITION_PROPERTIES = [
  'Net',
  'NetName',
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
  'hasNetclass',
  'existsOnLayer',
  'memberOf',
  'memberOfFootprint',
  'intersectsCourtyard',
  'insideCourtyard',
  'intersectsArea',
  'insideArea',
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

export interface Token {
  kind: 'open' | 'close' | 'atom' | 'string';
  value: string;
  line: number;
  column: number;
}

export function tokenizeDru(text: string): { tokens: Token[]; errors: CustomRuleError[] } {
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

export interface DruNode {
  head: string;
  args: Array<string | DruNode>;
  line: number;
  column: number;
}

export function parseDruNodes(tokens: Token[], errors: CustomRuleError[]): DruNode[] {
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

export const LENGTH_RE = /^(-?\d+(?:\.\d+)?)(mm|mil|in|um)?$/i;

export function parseRuleLength(text: string): number | null {
  const match = LENGTH_RE.exec(text.trim());
  if (!match) return null;
  const value = Number(match[1]);
  const unit = (match[2] ?? 'mm').toLowerCase();
  if (unit === 'mil') return value * 0.0254;
  if (unit === 'in') return value * 25.4;
  if (unit === 'um') return value / 1000;
  return value;
}

export function parseConstraint(node: DruNode, errors: CustomRuleError[]): CustomConstraint | null {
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
      if (arg === spec.kind) continue;
      if (spec.shape === 'enum') constraint.value = arg;
      if (spec.shape === 'disallow')
        constraint.value = constraint.value ? `${constraint.value} ${arg}` : arg;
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
    if (
      arg.head === 'opt' &&
      (spec.kind === 'track_angle' || spec.kind === 'track_segment_length')
    ) {
      errors.push({
        line: arg.line,
        column: arg.column,
        message: `${spec.kind} takes (min …)/(max …) only, no (opt …)`,
      });
      continue;
    }
    const raw = arg.args.find((entry): entry is string => typeof entry === 'string');
    // Angles are bare degrees in KiCad (`(min 135)`); a `deg` suffix is
    // accepted here and normalised away on serialize.
    const angleMatch =
      spec.shape === 'angle' && raw ? /^(\d+(?:\.\d+)?)(?:deg)?$/i.exec(raw) : null;
    const value =
      spec.shape === 'angle'
        ? angleMatch
          ? Number(angleMatch[1])
          : null
        : raw === undefined
          ? null
          : parseRuleLength(raw);
    if (value === null || value < 0 || (spec.shape === 'angle' && value > 180)) {
      errors.push({
        line: arg.line,
        column: arg.column,
        message:
          spec.shape === 'angle'
            ? `Bad ${spec.kind} ${arg.head} value "${raw ?? ''}" (use bare degrees 0–180, e.g. 135)`
            : `Bad ${spec.kind} ${arg.head} value "${raw ?? ''}" (use e.g. 0.5mm, 20mil)`,
      });
      continue;
    }
    constraint[arg.head as 'min' | 'opt' | 'max'] =
      spec.shape === 'count' ? Math.round(value) : value;
  }
  if (spec.shape === 'disallow') {
    const kinds = (constraint.value ?? '').split(' ').filter(Boolean);
    const bad = kinds.filter((kind) => !(spec.enumValues ?? []).includes(kind));
    if (kinds.length === 0 || bad.length > 0) {
      errors.push({
        line: node.line,
        column: node.column,
        message: `disallow needs item kinds from ${(spec.enumValues ?? []).join('/')} (got "${constraint.value ?? ''}")`,
      });
      return null;
    }
    constraint.value = [...new Set(kinds)].join(' ');
  } else if (spec.shape === 'enum') {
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
    let layers: string[] | undefined;
    let severity: CustomRuleSeverity | undefined;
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
      } else if (arg.head === 'layer') {
        layers = arg.args.filter((entry): entry is string => typeof entry === 'string');
        if (layers.length === 0)
          errors.push({
            line: arg.line,
            column: arg.column,
            message: `Rule "${name}": (layer …) needs at least one quoted layer name`,
          });
      } else if (arg.head === 'severity') {
        const raw = arg.args.find((entry): entry is string => typeof entry === 'string');
        if (raw === 'error' || raw === 'warning' || raw === 'ignore') severity = raw;
        else
          errors.push({
            line: arg.line,
            column: arg.column,
            message: `Rule "${name}": unknown severity "${raw ?? ''}" (use error/warning/ignore)`,
          });
      } else if (arg.head === 'constraint') {
        const constraint = parseConstraint(arg, errors);
        if (constraint) constraints.push(constraint);
      } else {
        errors.push({
          line: arg.line,
          column: arg.column,
          message: `Unknown rule form "${arg.head}" (expected condition, constraint, layer or severity)`,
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
      rules.push({
        name,
        condition,
        constraints,
        line: node.line,
        ...(layers && layers.length > 0 ? { layers } : {}),
        ...(severity ? { severity } : {}),
      });
  }
  return { version, rules, errors };
}

export const formatMm = (value: number) => `${Number(value.toFixed(4))}mm`;

export function serializeCustomRules(rules: CustomRule[]): string {
  const lines = ['(version 1)'];
  for (const rule of rules) {
    lines.push(`(rule "${rule.name.replace(/"/g, '\\"')}"`);
    lines.push(`  (condition "${rule.condition.replace(/"/g, '\\"')}")`);
    if (rule.layers && rule.layers.length > 0)
      lines.push(`  (layer ${rule.layers.map((layer) => `"${layer}"`).join(' ')})`);
    if (rule.severity) lines.push(`  (severity ${rule.severity})`);
    for (const constraint of rule.constraints) {
      if (constraint.value !== undefined) {
        lines.push(`  (constraint ${constraint.kind} ${constraint.value})`);
        continue;
      }
      const bounds = (['min', 'opt', 'max'] as const)
        .filter((bound) => constraint[bound] !== undefined)
        .map(
          (bound) =>
            `(${bound} ${['count', 'angle'].includes(CUSTOM_RULE_CONSTRAINTS.find((entry) => entry.kind === constraint.kind)?.shape ?? '') ? constraint[bound] : formatMm(constraint[bound] as number)})`,
        )
        .join(' ');
      lines.push(`  (constraint ${constraint.kind} ${bounds})`);
    }
    lines[lines.length - 1] += ')';
  }
  return `${lines.join('\n')}\n`;
}

/* ---------------- condition language ---------------- */

export type ConditionNode =
  | { kind: 'or' | 'and'; left: ConditionNode; right: ConditionNode }
  | { kind: 'not'; inner: ConditionNode }
  | {
      kind: 'compare';
      side: 'A' | 'B';
      property: string;
      op: string;
      literal: string | number;
    }
  | {
      kind: 'compareProperty';
      side: 'A' | 'B';
      property: string;
      op: string;
      otherSide: 'A' | 'B';
      otherProperty: string;
    }
  | { kind: 'call'; side: 'A' | 'B'; fn: string; arg: string };

export const NUMERIC_PROPERTIES = new Set(['Width', 'Hole_Size', 'Diameter']);
