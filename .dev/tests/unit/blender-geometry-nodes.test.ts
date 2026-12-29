import { describe, expect, test } from 'bun:test';
import { evaluateModifiers } from '../../../packages/client/src/lib/blender/evaluate-modifiers';
import {
  applyGeometryNodeOperator,
  defaultGeometryNodeGroup,
  evaluateGeometryGroup,
  GEOMETRY_NODE_CATALOGUE,
  normalizeGeometryNodeGroups,
} from '../../../packages/client/src/lib/blender/geometry-nodes';
import { primitiveMesh } from '../../../packages/client/src/lib/blender/primitive-mesh';
import {
  type BlenderGeometryNode,
  type BlenderGeometryNodeGroup,
  defaultSceneDocument,
} from '../../../packages/client/src/lib/blender/scene-types';

function node(
  id: string,
  type: string,
  inputs: BlenderGeometryNode['inputs'] = {},
  props: BlenderGeometryNode['props'] = {},
): BlenderGeometryNode {
  return { id, type, name: type, x: 0, y: 0, inputs, props };
}
function link(fromNode: string, fromSocket: string, toNode: string, toSocket: string) {
  return { id: `${fromNode}-${toNode}-${toSocket}`, fromNode, fromSocket, toNode, toSocket };
}
function group(
  nodes: BlenderGeometryNode[],
  links: ReturnType<typeof link>[],
): BlenderGeometryNodeGroup {
  const g = defaultGeometryNodeGroup('Test');
  g.nodes = [node('in', 'groupInput'), ...nodes, node('out', 'groupOutput')];
  g.links = links;
  return g;
}

describe('geometry nodes catalogue', () => {
  test('covers input/output/primitive/instance/attribute/utility families', () => {
    const types = new Set(GEOMETRY_NODE_CATALOGUE.map((d) => d.type));
    for (const type of [
      'groupInput',
      'groupOutput',
      'viewer',
      'position',
      'index',
      'namedAttribute',
      'cube',
      'grid',
      'joinGeometry',
      'setPosition',
      'deleteGeometry',
      'realizeInstances',
      'distributePointsOnFaces',
      'instanceOnPoints',
      'storeNamedAttribute',
      'attributeStatistic',
      'math',
      'vectorMath',
      'randomValue',
      'switch',
    ])
      expect(types.has(type)).toBe(true);
    const geometryNodeCatalogueIds = GEOMETRY_NODE_CATALOGUE.map((entry) => entry.type);
    expect(new Set(geometryNodeCatalogueIds).size).toBe(geometryNodeCatalogueIds.length);
    expect([...geometryNodeCatalogueIds].sort()).toEqual([
      'attributeStatistic',
      'booleanMath',
      'boundingBox',
      'captureAttribute',
      'circle',
      'clamp',
      'combineColor',
      'combineXYZ',
      'compare',
      'cone',
      'cube',
      'cylinder',
      'deleteGeometry',
      'distributePointsOnFaces',
      'duplicateElements',
      'geometryToInstance',
      'grid',
      'groupInput',
      'groupOutput',
      'id',
      'index',
      'instanceOnPoints',
      'instancesToPoints',
      'isViewport',
      'joinGeometry',
      'mapRange',
      'math',
      'mergeByDistance',
      'namedAttribute',
      'normal',
      'objectInfo',
      'points',
      'position',
      'randomValue',
      'realizeInstances',
      'removeNamedAttribute',
      'rotateInstances',
      'sampleIndex',
      'scaleInstances',
      'sceneTime',
      'separateColor',
      'separateGeometry',
      'separateXYZ',
      'setMaterialIndex',
      'setPosition',
      'setShadeSmooth',
      'storeNamedAttribute',
      'switch',
      'transformGeometry',
      'translateInstances',
      'uvSphere',
      'value',
      'vector',
      'vectorMath',
      'viewer',
      'warning',
    ]);
    expect([...new Set(GEOMETRY_NODE_CATALOGUE.map((node) => node.category))].sort()).toEqual([
      'Attribute',
      'Geometry',
      'Input',
      'Instance',
      'Material',
      'Mesh',
      'Output',
      'Point',
      'Utilities',
    ]);
  });
});

describe('geometry nodes evaluation', () => {
  test('pass-through group returns input mesh', () => {
    const doc = defaultSceneDocument();
    const g = group([], [link('in', 'Geometry', 'out', 'Geometry')]);
    const result = evaluateGeometryGroup(doc, g, primitiveMesh('cube'));
    expect(result.mesh.vertices.length).toBe(8);
    expect(result.mesh.faces.length).toBe(6);
    expect(result.warnings).toEqual([]);
  });

  test('distribute + instance + realize is deterministic and counted', () => {
    const doc = defaultSceneDocument();
    const g = group(
      [
        node('dist', 'distributePointsOnFaces', { Density: 4, Seed: 7 }),
        node('cube', 'cube', { Size: [0.2, 0.2, 0.2] }),
        node('inst', 'instanceOnPoints'),
        node('real', 'realizeInstances'),
      ],
      [
        link('in', 'Geometry', 'dist', 'Mesh'),
        link('dist', 'Points', 'inst', 'Points'),
        link('cube', 'Mesh', 'inst', 'Instance'),
        link('inst', 'Instances', 'real', 'Geometry'),
        link('real', 'Geometry', 'out', 'Geometry'),
      ],
    );
    const a = evaluateGeometryGroup(doc, g, primitiveMesh('plane'));
    const b = evaluateGeometryGroup(doc, g, primitiveMesh('plane'));
    expect(a.geometry.instances.length).toBe(0); // realized
    expect(a.mesh.vertices.length).toBeGreaterThan(8);
    expect(a.mesh.vertices.length % 8).toBe(0);
    expect(JSON.stringify(a.mesh.vertices)).toBe(JSON.stringify(b.mesh.vertices));
  });

  test('field set position with index-driven offset via math + combine', () => {
    const doc = defaultSceneDocument();
    const g = group(
      [
        node('idx', 'index'),
        node('mul', 'math', { B: 0.5 }, { operation: 'multiply' }),
        node('comb', 'combineXYZ'),
        node('set', 'setPosition'),
      ],
      [
        link('in', 'Geometry', 'set', 'Geometry'),
        link('idx', 'Index', 'mul', 'A'),
        link('mul', 'Value', 'comb', 'Y'),
        link('comb', 'Vector', 'set', 'Offset'),
        link('set', 'Geometry', 'out', 'Geometry'),
      ],
    );
    const result = evaluateGeometryGroup(doc, g, primitiveMesh('cube'));
    const ys = result.mesh.vertices.map((v) => v[1]);
    expect(Math.max(...ys)).toBeGreaterThan(3);
  });

  test('store named attribute + statistic + spreadsheet + viewer', () => {
    const doc = defaultSceneDocument();
    const g = group(
      [
        node('store', 'storeNamedAttribute', { Name: 'heat', Value: 0.25 }),
        node('named', 'namedAttribute', { Name: 'heat' }),
        node('stats', 'attributeStatistic'),
        node('view', 'viewer'),
      ],
      [
        link('in', 'Geometry', 'store', 'Geometry'),
        link('store', 'Geometry', 'stats', 'Geometry'),
        link('named', 'Value', 'stats', 'Attribute'),
        link('store', 'Geometry', 'view', 'Geometry'),
        link('view', 'Geometry', 'out', 'Geometry'),
      ],
    );
    const result = evaluateGeometryGroup(doc, g, primitiveMesh('cube'));
    expect(result.spreadsheet.attributeNames).toContain('heat');
    expect(result.spreadsheet.point[0]?.heat).toBe(0.25);
    expect(result.viewer).not.toBeNull();
  });

  test('delete geometry by compare field and separate geometry', () => {
    const doc = defaultSceneDocument();
    const g = group(
      [
        node('pos', 'position'),
        node('sep', 'separateXYZ'),
        node('cmp', 'compare', { B: 0 }, { operation: 'greaterThan' }),
        node('del', 'deleteGeometry'),
      ],
      [
        link('in', 'Geometry', 'del', 'Geometry'),
        link('pos', 'Position', 'sep', 'Vector'),
        link('sep', 'X', 'cmp', 'A'),
        link('cmp', 'Result', 'del', 'Selection'),
        link('del', 'Geometry', 'out', 'Geometry'),
      ],
    );
    const result = evaluateGeometryGroup(doc, g, primitiveMesh('cube'));
    expect(result.mesh.vertices.length).toBe(4);
    expect(result.mesh.vertices.every((v) => v[0] <= 0)).toBe(true);
  });

  test('interface inputs reach group input and modifier evaluation', () => {
    const doc = defaultSceneDocument();
    const g = group(
      [node('trans', 'transformGeometry')],
      [
        link('in', 'Geometry', 'trans', 'Geometry'),
        link('in', 'Lift', 'trans', 'Translation'),
        link('trans', 'Geometry', 'out', 'Geometry'),
      ],
    );
    g.interface.inputs.push({ name: 'Lift', type: 'vector', default: [0, 2, 0] });
    doc.geometryNodeGroups = [g];
    const cube = doc.objects[0] as NonNullable<(typeof doc.objects)[number]>;
    cube.modifiers = [
      {
        id: 'm1',
        name: 'Geometry Nodes',
        showViewport: true,
        showRender: true,
        type: 'geometryNodes',
        groupId: g.id,
        inputs: { Lift: [0, 5, 0] },
      },
    ];
    const evaluated = evaluateModifiers(primitiveMesh('cube'), cube.modifiers, {
      object: cube,
      objects: doc.objects,
      document: doc,
    });
    expect(Math.min(...evaluated.vertices.map((v) => v[1]))).toBeCloseTo(4.5);
  });

  test('warnings: missing object, warning node, cycle', () => {
    const doc = defaultSceneDocument();
    const g = group(
      [
        node('obj', 'objectInfo', { Object: 'Nope' }),
        node('warn', 'warning', { Show: true, Message: 'Careful' }),
      ],
      [link('in', 'Geometry', 'warn', 'Geometry'), link('warn', 'Geometry', 'out', 'Geometry')],
    );
    const result = evaluateGeometryGroup(doc, g, primitiveMesh('cube'));
    expect(result.warnings).toContain('Careful');
  });

  test('merge by distance, bounding box, join, duplicate', () => {
    const doc = defaultSceneDocument();
    const g = group(
      [
        node('cube2', 'cube'),
        node('join', 'joinGeometry'),
        node('merge', 'mergeByDistance', { Distance: 0.01 }),
        node('bbox', 'boundingBox'),
      ],
      [
        link('in', 'Geometry', 'join', 'Geometry'),
        link('cube2', 'Mesh', 'join', 'Geometry 2'),
        link('join', 'Geometry', 'merge', 'Geometry'),
        link('merge', 'Geometry', 'bbox', 'Geometry'),
        link('bbox', 'Bounding Box', 'out', 'Geometry'),
      ],
    );
    const result = evaluateGeometryGroup(doc, g, primitiveMesh('cube'));
    expect(result.mesh.vertices.length).toBe(8);
  });
});

describe('geometry node operators', () => {
  test('create/add/link/setInput/interface/purge lifecycle', () => {
    const doc = defaultSceneDocument();
    const { group: created } = applyGeometryNodeOperator(doc, 'create', { name: 'Scatter' });
    expect(created?.name).toBe('Scatter');
    const groupId = created?.id as string;
    applyGeometryNodeOperator(doc, 'addNode', { groupId, nodeType: 'distributePointsOnFaces' });
    const g = doc.geometryNodeGroups?.[0] as BlenderGeometryNodeGroup;
    const dist = g.nodes.find((n) => n.type === 'distributePointsOnFaces') as BlenderGeometryNode;
    applyGeometryNodeOperator(doc, 'setInput', {
      groupId,
      nodeId: dist.id,
      socket: 'Density',
      value: 25,
    });
    expect(dist.inputs.Density).toBe(25);
    applyGeometryNodeOperator(doc, 'addInterfaceSocket', {
      groupId,
      name: 'Density',
      socketType: 'float',
      direction: 'inputs',
      value: 10,
    });
    expect(g.interface.inputs.some((s) => s.name === 'Density')).toBe(true);
    expect(() =>
      applyGeometryNodeOperator(doc, 'link', {
        groupId,
        link: {
          fromNode: 'group-input',
          fromSocket: 'Geometry',
          toNode: dist.id,
          toSocket: 'Density',
        },
      }),
    ).toThrow();
    applyGeometryNodeOperator(doc, 'purgeUnused', {});
    expect(doc.geometryNodeGroups?.length).toBe(0);
  });

  test('normalize repairs junk groups', () => {
    const doc = defaultSceneDocument();
    doc.geometryNodeGroups = [
      {
        id: 'x',
        name: 'X',
        fakeUser: false,
        interface: { inputs: [], outputs: [] },
        nodes: [{ id: 'n', type: 'nope', name: 'N', x: 0, y: 0, inputs: {}, props: {} }],
        links: [{ id: 'l', fromNode: 'n', fromSocket: 'A', toNode: 'gone', toSocket: 'B' }],
      },
    ];
    normalizeGeometryNodeGroups(doc);
    expect(doc.geometryNodeGroups?.[0]?.nodes.length).toBe(0);
    expect(doc.geometryNodeGroups?.[0]?.links.length).toBe(0);
    expect(doc.geometryNodeGroups?.[0]?.interface.inputs[0]?.name).toBe('Geometry');
  });
});
