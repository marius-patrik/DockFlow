import { describe, expect, test } from 'bun:test';
import { activeWorld } from '../../../packages/client/src/lib/blender/active-world';
import { applyLightTreeOperator } from '../../../packages/client/src/lib/blender/apply-light-tree-operator';
import { applyWorldOperator } from '../../../packages/client/src/lib/blender/apply-world-operator';
import { bakeObject } from '../../../packages/client/src/lib/blender/baking';
import { evaluateLight } from '../../../packages/client/src/lib/blender/evaluate-light';
import { evaluateWorld } from '../../../packages/client/src/lib/blender/evaluate-world';
import { mistFactor } from '../../../packages/client/src/lib/blender/mist-factor';
import { nodeGroupUsers } from '../../../packages/client/src/lib/blender/node-groups';
import { normalizeWorlds } from '../../../packages/client/src/lib/blender/normalize-worlds';
import {
  type BlenderSceneDocument,
  defaultSceneDocument,
} from '../../../packages/client/src/lib/blender/scene-types';
import { searchShaderNodes } from '../../../packages/client/src/lib/blender/search-shader-nodes';

const lightOf = (document: BlenderSceneDocument) =>
  document.objects.find((o) => o.kind === 'light') as BlenderSceneDocument['objects'][number];

describe('world + light shader nodes', () => {
  test('catalogue carries world/light nodes', () => {
    const types = searchShaderNodes('').map((d) => d.type);
    for (const type of ['worldOutput', 'background', 'lightOutput', 'lightFalloff', 'iesTexture'])
      expect(types).toContain(type);
  });

  test('default scene world evaluates colour × strength', () => {
    const document = defaultSceneDocument();
    normalizeWorlds(document);
    const world = activeWorld(document);
    expect(world?.name).toBe('World');
    applyWorldOperator(document, 'update', {
      worldId: world?.id,
      color: [0.2, 0.4, 0.6],
      strength: 2,
      useNodes: false,
    });
    const evaluated = evaluateWorld(document, { direction: [0, 1, 0] });
    expect(evaluated.color).toEqual([0.2, 0.4, 0.6]);
    expect(evaluated.radiance).toEqual([0.4, 0.8, 1.2]);
  });

  test('multiple worlds: create/duplicate/setActive/delete/purge, last refused', () => {
    const document = defaultSceneDocument();
    const first = activeWorld(document);
    const { world: second } = applyWorldOperator(document, 'create', { name: 'Studio' });
    expect(activeWorld(document)?.id).toBe(second?.id);
    const { world: copy } = applyWorldOperator(document, 'duplicate', { worldId: second?.id });
    expect(copy?.name).toBe('Studio.001');
    applyWorldOperator(document, 'setActive', { worldId: first?.id });
    applyWorldOperator(document, 'toggleFakeUser', { worldId: second?.id });
    applyWorldOperator(document, 'purgeUnused');
    // Active + fake-user survive; the duplicate is purged.
    expect((document.worlds ?? []).map((w) => w.name).sort()).toEqual(['Studio', 'World']);
    applyWorldOperator(document, 'delete', { worldId: second?.id });
    expect(() => applyWorldOperator(document, 'delete', { worldId: first?.id })).toThrow(
      'last world',
    );
  });

  test('junk normalisation: duplicate ids dropped, names uniquified, active repaired', () => {
    const document = defaultSceneDocument();
    document.worlds = [
      ...(document.worlds ?? []),
      { ...(document.worlds?.[0] as object), name: 'World' } as never,
      {
        id: 'w2',
        name: 'World',
        fakeUser: false,
        useNodes: false,
        color: [9, -1, 0.5],
        strength: -3,
        mist: { use: true, start: -1, depth: 0, height: 0, falloff: 'bogus' },
      } as never,
    ];
    document.activeWorldId = 'missing';
    const worlds = normalizeWorlds(document);
    expect(worlds).toHaveLength(2);
    expect(worlds[1]?.name).toBe('World.001');
    expect(worlds[1]?.strength).toBe(0);
    expect(worlds[1]?.color[1]).toBe(0);
    expect(document.activeWorldId).toBe(worlds[0]!.id);
  });

  test('background node + sky compose; volume reaches evaluation', () => {
    const document = defaultSceneDocument();
    const world = activeWorld(document) as NonNullable<ReturnType<typeof activeWorld>>;
    // Sky texture into Background colour.
    applyWorldOperator(document, 'treeOperator', {
      worldId: world.id,
      treeOperator: 'add',
      treeOptions: { nodeType: 'skyTexture' },
    });
    const sky = activeWorld(document)?.nodeTree?.nodes.find((n) => n.type === 'skyTexture');
    const background = activeWorld(document)?.nodeTree?.nodes.find((n) => n.type === 'background');
    applyWorldOperator(document, 'treeOperator', {
      worldId: world.id,
      treeOperator: 'link',
      treeOptions: {
        link: {
          fromNode: sky?.id as string,
          fromSocket: 'Color',
          toNode: background?.id as string,
          toSocket: 'Color',
        },
      },
    });
    const up = evaluateWorld(document, { direction: [0, 0, 1] });
    const down = evaluateWorld(document, { direction: [0, 0, -1] });
    expect(up.color[2]).toBeGreaterThan(down.color[2]); // zenith bluer
    // Volume scatter into World Output volume.
    applyWorldOperator(document, 'treeOperator', {
      worldId: world.id,
      treeOperator: 'add',
      treeOptions: { nodeType: 'volumeScatter' },
    });
    const volume = activeWorld(document)?.nodeTree?.nodes.find((n) => n.type === 'volumeScatter');
    const output = activeWorld(document)?.nodeTree?.nodes.find((n) => n.type === 'worldOutput');
    applyWorldOperator(document, 'treeOperator', {
      worldId: world.id,
      treeOperator: 'setInput',
      treeOptions: { nodeId: volume?.id, socket: 'Density', value: 0.25 },
    });
    applyWorldOperator(document, 'treeOperator', {
      worldId: world.id,
      treeOperator: 'link',
      treeOptions: {
        link: {
          fromNode: volume?.id as string,
          fromSocket: 'BSDF',
          toNode: output?.id as string,
          toSocket: 'Volume',
        },
      },
    });
    expect(evaluateWorld(document).volumeDensity).toBeCloseTo(0.25);
  });

  test('light path splits camera vs shadow background', () => {
    const document = defaultSceneDocument();
    const world = activeWorld(document) as NonNullable<ReturnType<typeof activeWorld>>;
    const op = (treeOperator: never, treeOptions: object) =>
      applyWorldOperator(document, 'treeOperator', {
        worldId: world.id,
        treeOperator,
        treeOptions,
      });
    // Mix Shader: Fac = Is Camera Ray; camera → red background,
    // shadow → green background.
    op('add' as never, { nodeType: 'background' });
    op('add' as never, { nodeType: 'mixShader' });
    op('add' as never, { nodeType: 'lightPath' });
    const backgrounds =
      activeWorld(document)?.nodeTree?.nodes.filter((n) => n.type === 'background') ?? [];
    const mix = activeWorld(document)?.nodeTree?.nodes.find((n) => n.type === 'mixShader');
    const lightPath = activeWorld(document)?.nodeTree?.nodes.find((n) => n.type === 'lightPath');
    const output = activeWorld(document)?.nodeTree?.nodes.find((n) => n.type === 'worldOutput');
    op('setInput' as never, { nodeId: backgrounds[0]?.id, socket: 'Color', value: [0, 1, 0] });
    op('setInput' as never, { nodeId: backgrounds[1]?.id, socket: 'Color', value: [1, 0, 0] });
    const link = (fromNode: string, fromSocket: string, toNode: string, toSocket: string) =>
      op('link' as never, { link: { fromNode, fromSocket, toNode, toSocket } });
    link(lightPath?.id as string, 'Is Camera Ray', mix?.id as string, 'Fac');
    link(backgrounds[0]?.id as string, 'Background', mix?.id as string, 'Shader');
    link(backgrounds[1]?.id as string, 'Background', mix?.id as string, 'Shader_001');
    link(mix?.id as string, 'Shader', output?.id as string, 'Surface');
    expect(evaluateWorld(document, { rayType: 'camera' }).color).toEqual([1, 0, 0]);
    expect(evaluateWorld(document, { rayType: 'shadow' }).color).toEqual([0, 1, 0]);
    expect(evaluateWorld(document, { rayType: 'diffuse' }).color).toEqual([0, 1, 0]);
  });

  test('mist factor shapes', () => {
    const mist = { use: true, start: 5, depth: 10, height: 0, falloff: 'linear' as const };
    expect(mistFactor(mist, 5)).toBe(0);
    expect(mistFactor(mist, 10)).toBeCloseTo(0.5);
    expect(mistFactor(mist, 15)).toBe(1);
    expect(mistFactor({ ...mist, falloff: 'quadratic' }, 10)).toBeCloseTo(0.25);
    expect(mistFactor({ ...mist, falloff: 'inverseQuadratic' }, 10)).toBeCloseTo(0.75);
    expect(mistFactor({ ...mist, use: false }, 100)).toBe(0);
    expect(mistFactor({ ...mist, height: 10 }, 15, 5)).toBeCloseTo(0.5);
  });

  test('light nodes: emission colour, falloff distance, IES lobe', () => {
    const document = defaultSceneDocument();
    const light = lightOf(document);
    expect(evaluateLight(document, light).energy).toBe(1000);
    applyLightTreeOperator(document, light, 'setUseNodes', { useNodes: true });
    const emission = light.light?.nodeTree?.nodes.find((n) => n.type === 'emission');
    applyLightTreeOperator(document, light, 'setInput', {
      nodeId: emission?.id,
      socket: 'Color',
      value: [1, 0, 0],
    });
    expect(evaluateLight(document, light).colorLinear).toEqual([1, 0, 0]);
    // Light Falloff quadratic into Emission strength: 100 / d².
    applyLightTreeOperator(document, light, 'add', { nodeType: 'lightFalloff' });
    const falloff = light.light?.nodeTree?.nodes.find((n) => n.type === 'lightFalloff');
    applyLightTreeOperator(document, light, 'link', {
      link: {
        fromNode: falloff?.id as string,
        fromSocket: 'Quadratic',
        toNode: emission?.id as string,
        toSocket: 'Strength',
      },
    });
    expect(evaluateLight(document, light, { distance: 2 }).nodeStrength).toBeCloseTo(25);
    expect(evaluateLight(document, light, { distance: 10 }).nodeStrength).toBeCloseTo(1);
    expect(evaluateLight(document, light, { distance: 10 }).energy).toBeCloseTo(1000);
    // IES: relink strength from IES Fac (down = 1, horizon = 0).
    applyLightTreeOperator(document, light, 'add', { nodeType: 'iesTexture' });
    const ies = light.light?.nodeTree?.nodes.find((n) => n.type === 'iesTexture');
    applyLightTreeOperator(document, light, 'link', {
      link: {
        fromNode: ies?.id as string,
        fromSocket: 'Fac',
        toNode: emission?.id as string,
        toSocket: 'Strength',
      },
    });
    expect(evaluateLight(document, light).nodeStrength).toBeCloseTo(1);
  });

  test('node groups count world/light users and expand in world tree', () => {
    const document = defaultSceneDocument();
    document.nodeGroups = [
      {
        id: 'g1',
        name: 'Tint',
        fakeUser: false,
        interface: {
          inputs: [],
          outputs: [{ name: 'Color', type: 'color', default: [0, 0, 1] }],
        },
        tree: {
          nodes: [
            {
              id: 'gi',
              type: 'groupInput',
              name: 'Group Input',
              x: 0,
              y: 0,
              inputs: {},
              props: {},
            },
            {
              id: 'go',
              type: 'groupOutput',
              name: 'Group Output',
              x: 300,
              y: 0,
              inputs: { Color: [0, 0, 1] },
              props: {},
            },
          ],
          links: [],
        },
      },
    ];
    const world = activeWorld(document) as NonNullable<ReturnType<typeof activeWorld>>;
    applyWorldOperator(document, 'treeOperator', {
      worldId: world.id,
      treeOperator: 'add',
      treeOptions: { nodeType: 'group', groupId: 'g1' },
    });
    const instance = activeWorld(document)?.nodeTree?.nodes.find((n) => n.type === 'group');
    const background = activeWorld(document)?.nodeTree?.nodes.find((n) => n.type === 'background');
    applyWorldOperator(document, 'treeOperator', {
      worldId: world.id,
      treeOperator: 'link',
      treeOptions: {
        link: {
          fromNode: instance?.id as string,
          fromSocket: 'Color',
          toNode: background?.id as string,
          toSocket: 'Color',
        },
      },
    });
    expect(nodeGroupUsers(document).get('g1')).toBe(1);
    expect(evaluateWorld(document).color).toEqual([0, 0, 1]);
  });

  test('environment bake samples the active world', () => {
    const document = defaultSceneDocument();
    const world = activeWorld(document);
    applyWorldOperator(document, 'update', {
      worldId: world?.id,
      color: [1, 0, 0],
      strength: 1,
      useNodes: false,
    });
    const result = bakeObject(document, 'cube', { type: 'environment', size: 32 });
    const covered: number[] = [];
    for (let i = 0; i < result.pixels.length; i += 4) {
      if ((result.pixels[i + 3] as number) > 0) covered.push(i);
    }
    expect(covered.length).toBeGreaterThan(0);
    const first = covered[0] as number;
    expect(result.pixels[first]).toBeGreaterThan(200); // red channel
    expect(result.pixels[first + 1]).toBeLessThan(60);
  });

  test('worldless scene falls back to gradient, reset reseeds tree', () => {
    const document = defaultSceneDocument();
    document.worlds = [];
    document.activeWorldId = undefined;
    expect(evaluateWorld(document, { direction: [0, 0, 1] }).worldId).toBeNull();
    const { world } = applyWorldOperator(document, 'create', { name: 'Fresh' });
    applyWorldOperator(document, 'update', { worldId: world?.id, color: [0, 1, 0], strength: 3 });
    applyWorldOperator(document, 'resetTree', { worldId: world?.id });
    expect(evaluateWorld(document).radiance).toEqual([0, 3, 0]);
  });
});
