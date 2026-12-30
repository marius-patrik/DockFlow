import { defaultNodeSize } from './default-node-size';
import { emptyModel } from './empty-model';
import type { DiagramEdge, DiagramNode, ShapeKind, VisualModel } from './types';

function templateNode(
  id: string,
  label: string,
  shape: ShapeKind,
  x: number,
  y: number,
  parentId?: string | undefined,
): DiagramNode {
  const size = defaultNodeSize(shape, label);
  return { id, label, shape, x, y, width: size.width, height: size.height, parentId };
}

function templateEdge(
  source: string,
  target: string,
  label?: string | undefined,
  extra: Partial<DiagramEdge> = {},
): DiagramEdge {
  return {
    id: `e-${source}-${target}`,
    source,
    target,
    label,
    line: 'solid',
    arrow: 'arrow',
    routing: 'smoothstep',
    ...extra,
  };
}

export const VISUAL_TEMPLATES: Array<{ name: string; model: VisualModel }> = [
  {
    name: 'Blank flowchart',
    model: emptyModel('TD'),
  },
  {
    name: 'Flowchart',
    model: {
      direction: 'TD',
      extraLines: [],
      nodes: [
        templateNode('start', 'Start', 'stadium', 220, 0),
        templateNode('decision', 'Works?', 'diamond', 205, 130),
        templateNode('ship', 'Ship it', 'rect', 420, 300),
        templateNode('fix', 'Fix it', 'rect', 40, 300),
        templateNode('done', 'Done', 'stadium', 420, 440),
      ],
      edges: [
        templateEdge('start', 'decision'),
        templateEdge('decision', 'ship', 'Yes'),
        templateEdge('decision', 'fix', 'No'),
        templateEdge('fix', 'decision'),
        templateEdge('ship', 'done'),
      ],
    },
  },
  {
    name: 'Process with groups',
    model: {
      direction: 'LR',
      extraLines: [],
      nodes: [
        { ...templateNode('intake', 'Intake', 'group', 0, 0), width: 300, height: 300 },
        templateNode('request', 'Request', 'rounded', 70, 90, 'intake'),
        templateNode('triage', 'Triage', 'diamond', 60, 200, 'intake'),
        { ...templateNode('delivery', 'Delivery', 'group', 420, 0), width: 340, height: 300 },
        templateNode('build', 'Build', 'rect', 60, 90, 'delivery'),
        templateNode('release', 'Release', 'rect', 60, 200, 'delivery'),
        templateNode('user', 'User', 'actor', 860, 80),
        templateNode('db', 'PostgreSQL', 'database', 860, 260),
      ],
      edges: [
        templateEdge('request', 'triage'),
        templateEdge('triage', 'build', 'Accepted'),
        templateEdge('build', 'release'),
        templateEdge('release', 'user', 'Notifies'),
        templateEdge('build', 'db', 'Writes', { line: 'dashed' }),
      ],
    },
  },
  {
    name: 'Org chart',
    model: {
      direction: 'TD',
      extraLines: [],
      nodes: [
        templateNode('lead', 'Team lead', 'rect', 330, 0),
        templateNode('eng', 'Engineering', 'rounded', 60, 150),
        templateNode('design', 'Design', 'rounded', 330, 150),
        templateNode('ops', 'Operations', 'rounded', 600, 150),
        templateNode('frontend', 'Frontend', 'rect', 0, 300),
        templateNode('backend', 'Backend', 'rect', 190, 300),
        templateNode('research', 'Research', 'rect', 420, 300),
        templateNode('support', 'Support', 'rect', 640, 300),
      ],
      edges: [
        templateEdge('lead', 'eng', undefined, { arrow: 'none', routing: 'step' }),
        templateEdge('lead', 'design', undefined, { arrow: 'none', routing: 'step' }),
        templateEdge('lead', 'ops', undefined, { arrow: 'none', routing: 'step' }),
        templateEdge('eng', 'frontend', undefined, { arrow: 'none', routing: 'step' }),
        templateEdge('eng', 'backend', undefined, { arrow: 'none', routing: 'step' }),
        templateEdge('design', 'research', undefined, { arrow: 'none', routing: 'step' }),
        templateEdge('ops', 'support', undefined, { arrow: 'none', routing: 'step' }),
      ],
    },
  },
  {
    name: 'System architecture',
    model: {
      direction: 'LR',
      extraLines: [],
      nodes: [
        templateNode('user', 'User', 'actor', 0, 140),
        { ...templateNode('client', 'Client', 'group', 200, 40), width: 300, height: 320 },
        templateNode('ui', 'React UI', 'rect', 70, 80, 'client'),
        templateNode('editor', 'Visual editor', 'rect', 70, 200, 'client'),
        { ...templateNode('server', 'Server', 'group', 620, 40), width: 300, height: 320 },
        templateNode('api', 'Bun API', 'rect', 80, 80, 'server'),
        templateNode('auth', 'Better Auth', 'rounded', 70, 200, 'server'),
        templateNode('db', 'PostgreSQL', 'database', 1040, 140),
        templateNode('note', 'Diagrams persist\nlocal + account', 'note', 1020, 320),
      ],
      edges: [
        templateEdge('user', 'ui', 'Uses'),
        templateEdge('ui', 'editor'),
        templateEdge('ui', 'api', 'tRPC'),
        templateEdge('api', 'auth'),
        templateEdge('api', 'db', 'SQL'),
        templateEdge('editor', 'db', 'Autosaves', { line: 'dotted' }),
      ],
    },
  },
];
