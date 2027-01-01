import { omitUndefined } from '../omit-undefined';
import type {
  JsonValue,
  LayoutDocument,
  LayoutElementStyle,
  LayoutNode,
  LayoutSizeSpec,
} from './types';

const CONTAINERS = new Set(['row', 'column', 'stack', 'grid', 'overlay']);
const NODE_KEYS = new Set([
  'element',
  'container',
  'split',
  'windowArea',
  'children',
  'panes',
  'id',
  'size',
  'when',
  'props',
  'style',
  'gap',
  'align',
  'extra',
]);
const MAX_DEPTH = 32;
const MAX_NODES = 2000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function fail(path: string, message: string): never {
  throw new Error(`layout ${path}: ${message}`);
}

function asJson(value: unknown, path: string): JsonValue {
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  ) {
    return value as JsonValue;
  }
  if (Array.isArray(value)) return value.map((item, i) => asJson(item, `${path}[${i}]`));
  if (isRecord(value)) {
    const out: Record<string, JsonValue> = {};
    for (const [key, item] of Object.entries(value)) out[key] = asJson(item, `${path}.${key}`);
    return out;
  }
  return fail(path, 'value must be JSON data');
}

function extraOf(record: Record<string, unknown>, known: Set<string>, path: string) {
  // A serialised document carries its preserved unknown keys under
  // `extra`; merging them back keeps parse/serialise idempotent
  // instead of nesting `extra` inside itself on every round-trip.
  const extra: Record<string, JsonValue> = {
    ...(jsonObject(record.extra, `${path}.extra`) ?? {}),
  };
  for (const [key, value] of Object.entries(record)) {
    if (!known.has(key)) extra[key] = asJson(value, `${path}.${key}`);
  }
  return Object.keys(extra).length ? extra : undefined;
}

function parseSize(value: unknown, path: string): LayoutSizeSpec | undefined {
  if (value === undefined) return undefined;
  if (!isRecord(value)) fail(path, 'size must be an object');
  const size: LayoutSizeSpec = {};
  for (const key of ['basis', 'min', 'max'] as const) {
    if (value[key] !== undefined) {
      if (typeof value[key] !== 'string' || !value[key])
        fail(`${path}.${key}`, 'must be a non-empty string');
      size[key] = value[key] as string;
    }
  }
  for (const key of ['grow', 'shrink'] as const) {
    if (value[key] !== undefined) {
      if (
        typeof value[key] !== 'number' ||
        !Number.isFinite(value[key]) ||
        (value[key] as number) < 0
      ) {
        fail(`${path}.${key}`, 'must be a non-negative number');
      }
      size[key] = value[key] as number;
    }
  }
  return size;
}

function jsonObject(value: unknown, path: string): Record<string, JsonValue> | undefined {
  if (value === undefined) return undefined;
  const json = asJson(value, path);
  if (typeof json !== 'object' || json === null || Array.isArray(json))
    fail(path, 'must be an object');
  return json as Record<string, JsonValue>;
}

function nodeBase(value: Record<string, unknown>, path: string) {
  // Parsed nodes carry only the keys the document set: an explicit
  // `undefined` would make the explicit tree differ from the same
  // tree derived in code (and from its own JSON serialisation).
  const base = omitUndefined({
    id: typeof value.id === 'string' && value.id ? value.id : undefined,
    size: parseSize(value.size, `${path}.size`),
    when: typeof value.when === 'string' && value.when ? value.when : undefined,
    extra: extraOf(value, NODE_KEYS, path),
  });
  if (value.id !== undefined && base.id === undefined)
    fail(`${path}.id`, 'must be a non-empty string');
  if (value.when !== undefined && base.when === undefined)
    fail(`${path}.when`, 'must be a non-empty string');
  return base;
}

interface Budget {
  nodes: number;
}

function parseNode(value: unknown, path: string, depth: number, budget: Budget): LayoutNode {
  if (depth > MAX_DEPTH) fail(path, `nesting deeper than ${MAX_DEPTH}`);
  if (++budget.nodes > MAX_NODES) fail(path, `more than ${MAX_NODES} nodes`);
  if (!isRecord(value)) fail(path, 'node must be an object');
  const kinds = ['element', 'container', 'split', 'windowArea'].filter(
    (k) => value[k] !== undefined,
  );
  if (kinds.length !== 1)
    fail(path, 'node needs exactly one of element/container/split/windowArea');
  const base = nodeBase(value, path);
  if (value.element !== undefined) {
    if (typeof value.element !== 'string' || !value.element)
      fail(`${path}.element`, 'must be a non-empty string');
    return omitUndefined({
      ...base,
      element: value.element,
      props: jsonObject(value.props, `${path}.props`),
      style: jsonObject(value.style, `${path}.style`) as LayoutElementStyle | undefined,
    }) as LayoutNode;
  }
  if (value.container !== undefined) {
    if (typeof value.container !== 'string' || !CONTAINERS.has(value.container)) {
      fail(`${path}.container`, 'must be row/column/stack/grid/overlay');
    }
    if (!Array.isArray(value.children)) fail(`${path}.children`, 'must be an array');
    return omitUndefined({
      ...base,
      container: value.container as 'row',
      children: value.children.map((child, i) =>
        parseNode(child, `${path}.children[${i}]`, depth + 1, budget),
      ),
      gap: typeof value.gap === 'string' && value.gap ? value.gap : undefined,
      align: ['start', 'center', 'end', 'stretch'].includes(value.align as string)
        ? (value.align as 'start')
        : undefined,
    });
  }
  if (value.split !== undefined) {
    if (value.split !== 'horizontal' && value.split !== 'vertical')
      fail(`${path}.split`, 'must be horizontal/vertical');
    if (!Array.isArray(value.panes) || value.panes.length === 0)
      fail(`${path}.panes`, 'must be a non-empty array');
    return {
      ...base,
      split: value.split,
      panes: value.panes.map((pane, i) => {
        if (!isRecord(pane)) fail(`${path}.panes[${i}]`, 'must be an object');
        return omitUndefined({
          node: parseNode(pane.node, `${path}.panes[${i}].node`, depth + 1, budget),
          size: parseSize(pane.size, `${path}.panes[${i}].size`),
          collapsible: typeof pane.collapsible === 'boolean' ? pane.collapsible : undefined,
        });
      }),
    };
  }
  if (value.windowArea !== true) fail(`${path}.windowArea`, 'must be true');
  return { ...base, windowArea: true };
}

/** Fail-closed parse of a layout document; unknown keys/elements survive. */
export function parseLayoutDocument(value: unknown): LayoutDocument {
  if (!isRecord(value)) fail('$', 'document must be an object');
  if (value.kind !== 'layout') fail('$.kind', 'must be "layout"');
  if (value.version !== 1) fail('$.version', 'must be 1');
  const budget: Budget = { nodes: 0 };
  const settings = jsonObject(value.settings, '$.settings');
  return omitUndefined({
    kind: 'layout' as const,
    version: 1 as const,
    label: typeof value.label === 'string' && value.label ? value.label : undefined,
    root: parseNode(value.root, '$.root', 0, budget),
    settings,
    detached: Array.isArray(value.detached)
      ? value.detached.map((node, i) => parseNode(node, `$.detached[${i}]`, 0, budget))
      : undefined,
    extra: extraOf(
      value,
      new Set(['kind', 'version', 'label', 'root', 'settings', 'detached', 'extra']),
      '$',
    ),
  });
}
