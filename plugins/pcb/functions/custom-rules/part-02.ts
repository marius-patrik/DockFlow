/** Part 2 of 2 — split from ../custom-rules.ts; entry re-exports all parts. */
import { type Board, netName, padLayer, padPosition, pointSegmentDistance } from '../board';
import { type BoardDesignSetup, resolveNetClass } from '../board-setup';
import type {
  ConditionNode,
  CustomConstraint,
  CustomConstraintKind,
  CustomRule,
  RuleItem,
} from './part-01';
import {
  CONDITION_FUNCTIONS,
  CONDITION_PROPERTIES,
  emptyRuleItem,
  NUMERIC_PROPERTIES,
  parseRuleLength,
} from './part-01';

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
    const number = /^-?\d+(?:\.\d+)?(?:mm|mil|in|um)?/.exec(text.slice(i));
    if (number) {
      tokens.push(number[0]);
      i += number[0].length;
      continue;
    }
    errors.push(`Unexpected character "${ch}" in condition`);
    i++;
  }
  let pos = 0;
  const take = (expected?: string): string | undefined => {
    const token = tokens[pos];
    if (expected !== undefined && token !== expected) return undefined;
    pos++;
    return token;
  };
  // KiCad property-to-property comparison, e.g. `A.Net != B.Net`.
  const parsePropertyCompare = (
    side: 'A' | 'B',
    member: string,
    op: string,
  ): ConditionNode | null | undefined => {
    if ((tokens[pos] === 'A' || tokens[pos] === 'B') && tokens[pos + 1] === '.') {
      const otherSide = take() as 'A' | 'B';
      take('.');
      const otherProperty = take();
      if (!otherProperty) {
        errors.push(`Expected property after ${otherSide}. in condition`);
        return null;
      }
      if (!(CONDITION_PROPERTIES as readonly string[]).includes(otherProperty))
        errors.push(
          `Unknown condition property ${otherSide}.${otherProperty} (known: ${CONDITION_PROPERTIES.join(', ')})`,
        );
      else if (NUMERIC_PROPERTIES.has(member) !== NUMERIC_PROPERTIES.has(otherProperty))
        errors.push(
          `Type mismatch in condition: ${side}.${member} and ${otherSide}.${otherProperty} must both be numeric or both be strings`,
        );
      return { kind: 'compareProperty', side, property: member, op, otherSide, otherProperty };
    }
    return undefined;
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
    const propertyCompare = parsePropertyCompare(side, member, op);
    if (propertyCompare !== undefined) return propertyCompare;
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

export function propertyValue(item: RuleItem, property: string): string | number {
  switch (property) {
    case 'Net':
    case 'NetName':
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

/** KiCad string wildcards: `*` any run, `?` one character, case-insensitive. */
export function wildcardMatch(pattern: string, value: string): boolean {
  const source = pattern
    .split('')
    .map((ch) => (ch === '*' ? '.*' : ch === '?' ? '.' : ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    .join('');
  return new RegExp(`^${source}$`, 'i').test(value);
}

export function compareValues(
  value: string | number,
  op: string,
  other: string | number,
  wildcard = false,
): boolean {
  if (typeof value === 'number' && typeof other === 'number') {
    switch (op) {
      case '==':
        return Math.abs(value - other) < 1e-9;
      case '!=':
        return Math.abs(value - other) >= 1e-9;
      case '<':
        return value < other;
      case '<=':
        return value <= other;
      case '>':
        return value > other;
      default:
        return value >= other;
    }
  }
  const left = String(value).toLowerCase();
  const right = String(other).toLowerCase();
  if (op === '==' || op === '!=') {
    const equal = wildcard ? wildcardMatch(right, left) : left === right;
    return op === '!=' ? !equal : equal;
  }
  switch (op) {
    case '<':
      return left < right;
    case '<=':
      return left <= right;
    case '>':
      return left > right;
    default:
      return left >= right;
  }
}

export function evaluateCall(
  node: Extract<ConditionNode, { kind: 'call' }>,
  a: RuleItem,
  b: RuleItem | undefined,
  board: Board | undefined,
): boolean {
  const item = node.side === 'A' ? a : b;
  if (!item) return false;
  switch (node.fn) {
    case 'inNetClass':
    case 'hasNetclass':
      return item.netClass.toLowerCase() === node.arg.toLowerCase();
    case 'existsOnLayer':
      return item.layer === node.arg || item.type === 'via' || item.type === 'pad';
    case 'memberOf':
      return item.reference.toLowerCase().startsWith(node.arg.toLowerCase());
    case 'memberOfFootprint':
      return wildcardMatch(node.arg, item.reference);
    case 'intersectsCourtyard':
    case 'insideCourtyard': {
      if (!board) return item.reference === node.arg;
      const target = board.footprints.find((fp) => fp.reference === node.arg);
      if (!target) return false;
      return (
        Math.abs(item.x - target.x) <= target.courtyardWidth / 2 &&
        Math.abs(item.y - target.y) <= target.courtyardHeight / 2
      );
    }
    case 'intersectsArea':
    case 'insideArea': {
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

export function evaluateNode(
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
      return compareValues(propertyValue(item, node.property), node.op, node.literal, true);
    }
    case 'compareProperty': {
      const item = node.side === 'A' ? a : b;
      const other = node.otherSide === 'A' ? a : b;
      if (!item || !other) return false;
      return compareValues(
        propertyValue(item, node.property),
        node.op,
        propertyValue(other, node.otherProperty),
      );
    }
    case 'call':
      return evaluateCall(node, a, b, board);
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
  severity: 'error' | 'warning' | 'ignore';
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
    if (rule.layers && rule.layers.length > 0) {
      if (!rule.layers.includes(a.layer)) continue;
      if (b && !rule.layers.includes(b.layer)) continue;
    }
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
        severity: rule.severity ?? 'error',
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

export interface CoupledTrack {
  start: [number, number];
  end: [number, number];
  width: number;
  layer: string;
}

/**
 * Uncoupled length of one differential-pair side (KiCad
 * `diff_pair_uncoupled`): a segment counts as coupled when a
 * same-layer segment of the partner net runs within `coupledGapMm`
 * copper-edge gap of it; the lengths of the remaining segments sum.
 * Segment-granular (a partly-coupled segment counts whole), stated
 * in the DRC marker, never faked as a sampled centreline integral.
 */
export function uncoupledLengthMm(
  side: CoupledTrack[],
  partner: CoupledTrack[],
  coupledGapMm: number,
): number {
  const edgeGap = (a: CoupledTrack, b: CoupledTrack): number =>
    Math.min(
      pointSegmentDistance(a.start[0], a.start[1], b.start, b.end),
      pointSegmentDistance(a.end[0], a.end[1], b.start, b.end),
      pointSegmentDistance(b.start[0], b.start[1], a.start, a.end),
      pointSegmentDistance(b.end[0], b.end[1], a.start, a.end),
    ) -
    (a.width + b.width) / 2;
  let uncoupled = 0;
  for (const segment of side) {
    const coupled = partner.some(
      (other) => other.layer === segment.layer && edgeGap(segment, other) <= coupledGapMm,
    );
    if (!coupled)
      uncoupled += Math.hypot(segment.end[0] - segment.start[0], segment.end[1] - segment.start[1]);
  }
  return uncoupled;
}
