import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
export interface ExplainPlanNode {
  id: string;
  label: string;
  detail: string | null;
  cost: number | null;
  rows: number | null;
  children: ExplainPlanNode[];
}

type Row = Record<string, unknown>;

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function postgresNode(plan: Row): ExplainPlanNode {
  const relation = typeof plan['Relation Name'] === 'string' ? plan['Relation Name'] : null;
  const index = typeof plan['Index Name'] === 'string' ? plan['Index Name'] : null;
  const filter = typeof plan.Filter === 'string' ? plan.Filter : null;
  const plans = Array.isArray(plan.Plans) ? plan.Plans : [];
  return {
    id: '',
    label: typeof plan['Node Type'] === 'string' ? plan['Node Type'] : 'Plan',
    detail: [relation, index, filter].filter(Boolean).join(' · ') || null,
    cost: asNumber(plan['Total Cost']),
    rows: asNumber(plan['Plan Rows']),
    children: plans
      .filter((child): child is Row => typeof child === 'object' && child !== null)
      .map(postgresNode),
  };
}

function jsonPlan(value: unknown): ExplainPlanNode[] {
  const parsed = typeof value === 'string' ? safeJson(value) : value;
  const roots = Array.isArray(parsed) ? parsed : [parsed];
  const nodes: ExplainPlanNode[] = [];
  for (const root of roots) {
    if (typeof root !== 'object' || root === null) continue;
    const plan = (root as Row).Plan;
    if (typeof plan === 'object' && plan !== null) nodes.push(postgresNode(plan as Row));
  }
  return nodes;
}

function safeJson(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch (error) {
    ignoreCaughtError(
      'parse explain plan json',
      error,
      'a non-JSON plan payload yields no plan nodes',
    );
    return null;
  }
}

function sqlitePlan(rows: Row[]): ExplainPlanNode[] {
  const byId = new Map<number, ExplainPlanNode>();
  const roots: ExplainPlanNode[] = [];
  for (const row of rows) {
    const node: ExplainPlanNode = {
      id: '',
      label: typeof row.detail === 'string' ? row.detail : 'Step',
      detail: null,
      cost: null,
      rows: null,
      children: [],
    };
    const id = asNumber(row.id);
    if (id !== null) byId.set(id, node);
    const parent = asNumber(row.parent);
    const parentNode = parent !== null && parent !== 0 ? byId.get(parent) : undefined;
    if (parentNode) parentNode.children.push(node);
    else roots.push(node);
  }
  return roots;
}

/**
 * Parse an EXPLAIN result into a plan tree for the Database panel
 * (UX checklist §20 Database, TODO row 61): Postgres FORMAT JSON
 * (nested Plans with cost/rows), SQLite EXPLAIN QUERY PLAN
 * (id/parent/detail), and any other result as flat text lines so
 * the viewer always shows what the engine said.
 */
function assignIds(nodes: ExplainPlanNode[], prefix: string): ExplainPlanNode[] {
  nodes.forEach((node, index) => {
    node.id = `${prefix}${index}`;
    assignIds(node.children, `${node.id}/`);
  });
  return nodes;
}

export function parseExplainPlan(columns: string[], rows: Row[]): ExplainPlanNode[] {
  if (columns.includes('QUERY PLAN') && rows.length > 0) {
    const nodes = jsonPlan(rows[0]?.['QUERY PLAN']);
    if (nodes.length > 0) return assignIds(nodes, '');
  }
  if (columns.includes('EXPLAIN') && rows.length > 0) {
    const nodes = jsonPlan(rows[0]?.EXPLAIN);
    if (nodes.length > 0) return assignIds(nodes, '');
  }
  if (columns.includes('detail') && columns.includes('parent')) {
    return assignIds(sqlitePlan(rows), '');
  }
  return assignIds(
    rows.map((row) => ({
      id: '',
      label: columns.map((column) => String(row[column] ?? '')).join(' · '),
      detail: null,
      cost: null,
      rows: null,
      children: [],
    })),
    '',
  );
}
