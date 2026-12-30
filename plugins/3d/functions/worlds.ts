import type { PartialUndefined } from '@dockflow/lib/omit-undefined';
import { hexToLinear, linearToHex } from './materials';
import { normalizeNodeGroups } from './node-groups';
import type {
  BlenderMistFalloff,
  BlenderObject,
  BlenderSceneDocument,
  BlenderShaderNodeTree,
  BlenderWorld,
  BlenderWorldMist,
  Vec3,
} from './scene-types';
import { evaluateNodeTree, type ShaderSample } from './shader-evaluate';
import {
  applyShaderNodeOperator,
  createShaderNode,
  normalizeShaderTree,
  type ShaderNodeOperator,
  type ShaderNodeOperatorOptions,
} from './shader-nodes';

/** World + light shader nodes (slice 26, §8): world data-blocks
 * (background/sky/volume graph into World Output, mist settings,
 * multiple worlds with one active) and node-based lights
 * (Emission/Light Falloff/IES into Light Output). Evaluation runs
 * through the slice-22 graph evaluator with ray-path samples, so
 * Light Path splits camera vs shadow/diffuse backgrounds and node
 * groups compose inside world/light trees. */

const clampNum = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;

const color3 = (value: unknown, fallback: Vec3): Vec3 =>
  Array.isArray(value)
    ? ([0, 1, 2].map((i) => clampNum(value[i], 0, 100, fallback[i] as number)) as Vec3)
    : [...fallback];

let worldCounter = 0;
function newWorldId(): string {
  worldCounter += 1;
  return `world:${Date.now().toString(36)}:${worldCounter}`;
}

export function defaultMist(): BlenderWorldMist {
  return { use: false, start: 5, depth: 25, height: 0, falloff: 'quadratic' };
}

export function normalizeMist(value: unknown): BlenderWorldMist {
  const raw = (value ?? {}) as Partial<BlenderWorldMist>;
  const falloffs: BlenderMistFalloff[] = ['quadratic', 'linear', 'inverseQuadratic'];
  return {
    use: raw.use === true,
    start: clampNum(raw.start, 0, 100000, 5),
    depth: clampNum(raw.depth, 0.01, 100000, 25),
    height: clampNum(raw.height, -100000, 100000, 0),
    falloff: falloffs.includes(raw.falloff as BlenderMistFalloff)
      ? (raw.falloff as BlenderMistFalloff)
      : 'quadratic',
  };
}

/** Mist factor 0..1 at a camera distance (and optional height):
 * 0 before start, 1 at start+depth, shaped by the falloff; height
 * fades mist out above the mist height when set. */
export function mistFactor(mist: BlenderWorldMist, distance: number, height = 0): number {
  if (!mist.use) return 0;
  const t = Math.min(1, Math.max(0, (distance - mist.start) / mist.depth));
  let factor =
    mist.falloff === 'linear' ? t : mist.falloff === 'inverseQuadratic' ? 1 - (1 - t) ** 2 : t * t;
  if (mist.height > 0) factor *= Math.min(1, Math.max(0, 1 - height / mist.height));
  return factor;
}

/** Default world tree: Background (seeded from colour/strength)
 * into World Output. */
export function defaultWorldTree(world: Pick<BlenderWorld, 'color' | 'strength'>) {
  const background = createShaderNode('background', 0, 0, 'node:background');
  background.inputs = { Color: [...world.color] as Vec3, Strength: world.strength };
  const output = createShaderNode('worldOutput', 320, 0, 'node:world-output');
  return {
    nodes: [background, output],
    links: [
      {
        id: 'link:world-surface',
        fromNode: background.id,
        fromSocket: 'Background',
        toNode: output.id,
        toSocket: 'Surface',
      },
    ],
  } satisfies BlenderShaderNodeTree;
}

/** Default light tree: Emission (seeded from colour, strength 1 —
 * energy stays the multiplier) into Light Output. */
export function defaultLightTree(colorHex: string): BlenderShaderNodeTree {
  const emission = createShaderNode('emission', 0, 0, 'node:light-emission');
  emission.inputs = { Color: hexToLinear(colorHex), Strength: 1 };
  const output = createShaderNode('lightOutput', 320, 0, 'node:light-output');
  return {
    nodes: [emission, output],
    links: [
      {
        id: 'link:light-surface',
        fromNode: emission.id,
        fromSocket: 'BSDF',
        toNode: output.id,
        toSocket: 'Surface',
      },
    ],
  };
}

export function createWorld(name = 'World'): BlenderWorld {
  const world: BlenderWorld = {
    id: newWorldId(),
    name,
    fakeUser: false,
    useNodes: true,
    color: [0.05, 0.05, 0.05],
    strength: 1,
    mist: defaultMist(),
  };
  world.nodeTree = defaultWorldTree(world);
  return world;
}

export function normalizeWorld(
  value: unknown,
  document: BlenderSceneDocument,
): BlenderWorld | null {
  const raw = (value ?? {}) as Partial<BlenderWorld>;
  if (typeof raw.id !== 'string' || !raw.id) return null;
  const world: BlenderWorld = {
    id: raw.id.slice(0, 100),
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 200) : 'World',
    fakeUser: raw.fakeUser === true,
    useNodes: raw.useNodes !== false,
    color: color3(raw.color, [0.05, 0.05, 0.05]),
    strength: clampNum(raw.strength, 0, 100000, 1),
    mist: normalizeMist(raw.mist),
  };
  if (raw.nodeTree) world.nodeTree = normalizeShaderTree(raw.nodeTree, document.nodeGroups ?? []);
  return world;
}

/** Junk-tolerant document normalisation: unique ids, unique names,
 * dangling active id repaired to the first world. A document with
 * no worlds stays worldless (older scenes; evaluation falls back
 * to the neutral gradient). */
export function normalizeWorlds(document: BlenderSceneDocument): BlenderWorld[] {
  normalizeNodeGroups(document);
  const seen = new Set<string>();
  const names = new Set<string>();
  const worlds: BlenderWorld[] = [];
  for (const raw of (document.worlds ?? []).slice(0, 64)) {
    const world = normalizeWorld(raw, document);
    if (!world || seen.has(world.id)) continue;
    seen.add(world.id);
    if (names.has(world.name)) world.name = uniqueWorldName(worlds, world.name);
    names.add(world.name);
    worlds.push(world);
  }
  document.worlds = worlds;
  if (!worlds.some((w) => w.id === document.activeWorldId)) document.activeWorldId = worlds[0]?.id;
  return worlds;
}

export function uniqueWorldName(worlds: BlenderWorld[], base: string): string {
  const names = new Set(worlds.map((w) => w.name));
  if (!names.has(base)) return base;
  for (let i = 1; ; i++) {
    const candidate = `${base}.${String(i).padStart(3, '0')}`;
    if (!names.has(candidate)) return candidate;
  }
}

export function activeWorld(document: BlenderSceneDocument): BlenderWorld | null {
  const worlds = document.worlds ?? [];
  return worlds.find((w) => w.id === document.activeWorldId) ?? worlds[0] ?? null;
}

export interface WorldEvaluation {
  worldId: string | null;
  name: string | null;
  /** Background colour before strength (linear RGB). */
  color: Vec3;
  strength: number;
  /** color × strength — what the camera/ray receives. */
  radiance: Vec3;
  volumeColor: Vec3;
  volumeDensity: number;
  mistFactor: number;
  nodeCount: number;
}

/** Evaluates the active world for a view direction + ray type.
 * Direction is the ray direction; the shading sample normal/view
 * carry it so Sky/Environment/Light Path nodes answer per ray. */
export function evaluateWorld(
  document: BlenderSceneDocument,
  sample: ShaderSample & { direction?: Vec3 } = {},
): WorldEvaluation {
  const world = activeWorld(document);
  const direction = sample.direction ?? sample.view ?? [0, 0, 1];
  if (!world) {
    const t = Math.min(1, Math.max(0, 0.5 + direction[2] * 0.5));
    const color: Vec3 = [0.9 + (0.15 - 0.9) * t, 0.75 + (0.35 - 0.75) * t, 0.55 + (0.8 - 0.55) * t];
    return {
      worldId: null,
      name: null,
      color,
      strength: 1,
      radiance: color,
      volumeColor: [0.5, 0.5, 0.5],
      volumeDensity: 0,
      mistFactor: 0,
      nodeCount: 0,
    };
  }
  let color = world.color;
  let strength = world.strength;
  let volumeColor: Vec3 = [0.5, 0.5, 0.5];
  let volumeDensity = 0;
  let nodeCount = 0;
  if (world.useNodes && world.nodeTree) {
    const evaluated = evaluateNodeTree(
      world.nodeTree,
      'worldOutput',
      { ...sample, normal: direction, view: direction },
      document.images ?? [],
      document.nodeGroups ?? [],
    );
    color = evaluated.closure.emissionColor;
    strength = evaluated.closure.emissionStrength;
    volumeColor = evaluated.closure.volumeColor;
    volumeDensity = evaluated.closure.volumeDensity;
    nodeCount = evaluated.nodeCount;
  }
  return {
    worldId: world.id,
    name: world.name,
    color,
    strength,
    radiance: [color[0] * strength, color[1] * strength, color[2] * strength],
    volumeColor,
    volumeDensity,
    mistFactor: mistFactor(world.mist, sample.distance ?? sample.rayLength ?? 0),
    nodeCount,
  };
}

export interface LightEvaluation {
  objectId: string;
  useNodes: boolean;
  /** Effective light colour, #rrggbb. */
  color: string;
  colorLinear: Vec3;
  /** Effective energy: base energy × node strength. */
  energy: number;
  nodeStrength: number;
  nodeCount: number;
}

/** Effective light colour/energy at a shading distance. Node
 * shading: the Light Output surface closure's emission colour is
 * the colour, its strength (Light Falloff/IES driven) multiplies
 * the light's energy. */
export function evaluateLight(
  document: BlenderSceneDocument,
  object: BlenderObject,
  sample: ShaderSample = {},
): LightEvaluation {
  const light = object.light;
  if (!light) throw new Error('Object is not a light');
  if (!light.useNodes || !light.nodeTree) {
    return {
      objectId: object.id,
      useNodes: false,
      color: light.color,
      colorLinear: hexToLinear(light.color),
      energy: light.energy,
      nodeStrength: 1,
      nodeCount: 0,
    };
  }
  const evaluated = evaluateNodeTree(
    light.nodeTree,
    'lightOutput',
    sample,
    document.images ?? [],
    document.nodeGroups ?? [],
  );
  const colorLinear = evaluated.closure.emissionColor;
  const nodeStrength = evaluated.closure.emissionStrength;
  return {
    objectId: object.id,
    useNodes: true,
    color: linearToHex(colorLinear),
    colorLinear,
    energy: light.energy * nodeStrength,
    nodeStrength,
    nodeCount: evaluated.nodeCount,
  };
}

export type WorldOperator =
  | 'create'
  | 'duplicate'
  | 'rename'
  | 'delete'
  | 'setActive'
  | 'toggleFakeUser'
  | 'purgeUnused'
  | 'update'
  | 'treeOperator'
  | 'resetTree';

export interface WorldOperatorOptions {
  worldId?: string | undefined;
  name?: string | undefined;
  color?: Vec3 | undefined;
  strength?: number | undefined;
  useNodes?: boolean | undefined;
  mist?: PartialUndefined<BlenderWorldMist> | undefined;
  treeOperator?: ShaderNodeOperator | undefined;
  treeOptions?: ShaderNodeOperatorOptions | undefined;
}

/** Applies one world edit in place; throws plain errors. */
export function applyWorldOperator(
  document: BlenderSceneDocument,
  operator: WorldOperator,
  options: WorldOperatorOptions = {},
): { world: BlenderWorld | null } {
  const worlds = normalizeWorlds(document);
  const target = options.worldId
    ? worlds.find((w) => w.id === options.worldId)
    : activeWorld(document);
  const requireWorld = () => {
    if (!target) throw new Error('World not found');
    return target;
  };
  switch (operator) {
    case 'create': {
      const world = createWorld(uniqueWorldName(worlds, options.name?.trim() || 'World'));
      worlds.push(world);
      document.activeWorldId = world.id;
      return { world };
    }
    case 'duplicate': {
      const source = requireWorld();
      const copy: BlenderWorld = structuredClone(source);
      copy.id = newWorldId();
      copy.name = uniqueWorldName(worlds, source.name);
      worlds.push(copy);
      document.activeWorldId = copy.id;
      return { world: copy };
    }
    case 'rename': {
      const world = requireWorld();
      if (!options.name?.trim()) throw new Error('Name required');
      world.name = uniqueWorldName(
        worlds.filter((w) => w.id !== world.id),
        options.name.trim().slice(0, 200),
      );
      return { world };
    }
    case 'delete': {
      const world = requireWorld();
      if (worlds.length <= 1) throw new Error('Cannot delete the last world');
      document.worlds = worlds.filter((w) => w.id !== world.id);
      if (document.activeWorldId === world.id) document.activeWorldId = document.worlds[0]?.id;
      return { world: activeWorld(document) };
    }
    case 'setActive': {
      const world = requireWorld();
      document.activeWorldId = world.id;
      return { world };
    }
    case 'toggleFakeUser': {
      const world = requireWorld();
      world.fakeUser = !world.fakeUser;
      return { world };
    }
    case 'purgeUnused': {
      document.worlds = worlds.filter((w) => w.fakeUser || w.id === document.activeWorldId);
      return { world: activeWorld(document) };
    }
    case 'update': {
      const world = requireWorld();
      if (options.color) world.color = color3(options.color, world.color);
      if (options.strength !== undefined)
        world.strength = clampNum(options.strength, 0, 100000, world.strength);
      if (options.useNodes !== undefined) {
        world.useNodes = options.useNodes;
        if (world.useNodes && !world.nodeTree) world.nodeTree = defaultWorldTree(world);
      }
      if (options.mist) world.mist = normalizeMist({ ...world.mist, ...options.mist });
      return { world };
    }
    case 'treeOperator': {
      const world = requireWorld();
      if (!options.treeOperator || options.treeOperator === 'reset')
        throw new Error('Tree operator required');
      applyShaderNodeOperator(
        world,
        options.treeOperator,
        {
          ...options.treeOptions,
          defaultTree: defaultWorldTree(world),
        },
        document.nodeGroups ?? [],
      );
      world.useNodes = true;
      return { world };
    }
    case 'resetTree': {
      const world = requireWorld();
      world.nodeTree = defaultWorldTree(world);
      world.useNodes = true;
      return { world };
    }
  }
}

/** Light tree edits (graph operators + reset) in place. */
export function applyLightTreeOperator(
  document: BlenderSceneDocument,
  object: BlenderObject,
  operator: ShaderNodeOperator | 'resetTree' | 'setUseNodes',
  options: ShaderNodeOperatorOptions & { useNodes?: boolean | undefined } = {},
): LightEvaluation {
  const light = object.light;
  if (!light) throw new Error('Object is not a light');
  normalizeWorlds(document);
  if (operator === 'setUseNodes') {
    light.useNodes = options.useNodes === true;
    if (light.useNodes && !light.nodeTree) light.nodeTree = defaultLightTree(light.color);
  } else if (operator === 'resetTree' || operator === 'reset') {
    light.nodeTree = defaultLightTree(light.color);
    light.useNodes = true;
  } else {
    applyShaderNodeOperator(
      light,
      operator,
      {
        ...options,
        defaultTree: defaultLightTree(light.color),
      },
      document.nodeGroups ?? [],
    );
    light.useNodes = true;
  }
  if (light.nodeTree)
    light.nodeTree = normalizeShaderTree(light.nodeTree, document.nodeGroups ?? []);
  return evaluateLight(document, object);
}
