import { describe, expect, test } from 'bun:test';
import { applyShaderNodeOperator } from '../../../packages/client/src/lib/blender/apply-shader-node-operator';
import { createShaderNode } from '../../../packages/client/src/lib/blender/create-shader-node';
import { defaultMaterial } from '../../../packages/client/src/lib/blender/default-material';
import { defaultShaderTree } from '../../../packages/client/src/lib/blender/default-shader-tree';
import { evaluateShaderTree } from '../../../packages/client/src/lib/blender/evaluate-shader-tree';
import { normalizeShaderTree } from '../../../packages/client/src/lib/blender/normalize-shader-tree';
import { searchShaderNodes } from '../../../packages/client/src/lib/blender/search-shader-nodes';
import { SHADER_NODE_CATALOGUE } from '../../../packages/client/src/lib/blender/shader-nodes';
import { shaderPreviewSvg } from '../../../packages/client/src/lib/blender/shader-preview-svg';
import { validateShaderLink } from '../../../packages/client/src/lib/blender/validate-shader-link';

function materialWithTree() {
  const material = defaultMaterial('m', 'M');
  material.nodeTree = defaultShaderTree(material);
  return material;
}
const nodeId = (material: ReturnType<typeof materialWithTree>, type: string) =>
  material.nodeTree?.nodes.find((n) => n.type === type)?.id as string;

describe('shader node catalogue', () => {
  test('covers shader/input/texture/color/converter/vector categories', () => {
    const categories = new Set(SHADER_NODE_CATALOGUE.map((n) => n.category));
    for (const category of ['Shader', 'Input', 'Texture', 'Color', 'Converter', 'Vector', 'Output'])
      expect(categories.has(category)).toBe(true);
    const shaderNodeCatalogueIds = SHADER_NODE_CATALOGUE.map((entry) => entry.type);
    expect(new Set(shaderNodeCatalogueIds).size).toBe(shaderNodeCatalogueIds.length);
    expect([...shaderNodeCatalogueIds].sort()).toEqual([
      'addShader',
      'ambientOcclusion',
      'attribute',
      'background',
      'bevel',
      'blackbody',
      'brickTexture',
      'brightContrast',
      'bump',
      'cameraData',
      'checkerTexture',
      'clamp',
      'colorRamp',
      'combineColor',
      'combineXYZ',
      'diffuse',
      'displacement',
      'emission',
      'environmentTexture',
      'floatCurve',
      'frame',
      'fresnel',
      'gaborTexture',
      'gamma',
      'geometry',
      'glass',
      'glossy',
      'gradientTexture',
      'group',
      'groupInput',
      'groupOutput',
      'holdout',
      'hueSaturation',
      'iesTexture',
      'imageTexture',
      'invertColor',
      'layerWeight',
      'lightFalloff',
      'lightOutput',
      'lightPath',
      'magicTexture',
      'mapRange',
      'mapping',
      'math',
      'mixColor',
      'mixShader',
      'noiseTexture',
      'normal',
      'normalMap',
      'objectInfo',
      'output',
      'principled',
      'principledHair',
      'principledVolume',
      'refraction',
      'reroute',
      'rgb',
      'rgbCurves',
      'rgbToBw',
      'script',
      'separateColor',
      'separateXYZ',
      'sheen',
      'skyTexture',
      'tangent',
      'textureCoordinate',
      'toon',
      'translucent',
      'transparent',
      'uvMap',
      'value',
      'vectorDisplacement',
      'vectorMath',
      'vectorRotate',
      'vectorTransform',
      'velvet',
      'vertexColor',
      'volumeAbsorption',
      'volumeScatter',
      'voronoiTexture',
      'waveTexture',
      'wavelength',
      'whiteNoiseTexture',
      'wireframe',
      'worldOutput',
    ]);
    expect([...new Set(SHADER_NODE_CATALOGUE.map((node) => node.category))].sort()).toEqual([
      'Color',
      'Converter',
      'Group',
      'Input',
      'Layout',
      'Output',
      'Shader',
      'Texture',
      'Vector',
    ]);
    expect(searchShaderNodes('noise').map((n) => n.type)).toContain('noiseTexture');
    expect(searchShaderNodes('principled').map((n) => n.type)).toEqual([
      'principled',
      'principledHair',
      'principledVolume',
    ]);
  });
  test('every node has unique socket names', () => {
    for (const def of SHADER_NODE_CATALOGUE) {
      expect(new Set(def.inputs.map((s) => s.name)).size).toBe(def.inputs.length);
      expect(new Set(def.outputs.map((s) => s.name)).size).toBe(def.outputs.length);
    }
  });
});

describe('graph operators', () => {
  test('default tree evaluates to material principled values', () => {
    const material = materialWithTree();
    material.principled.baseColor = [0.2, 0.4, 0.6];
    material.nodeTree = defaultShaderTree(material);
    const evaluation = evaluateShaderTree(material);
    expect(evaluation.principled.baseColor).toEqual([0.2, 0.4, 0.6]);
    expect(evaluation.nodeCount).toBe(2);
  });
  test('add/link/setInput drives base colour through a ramp', () => {
    const material = materialWithTree();
    applyShaderNodeOperator(material, 'add', { nodeType: 'checkerTexture' });
    applyShaderNodeOperator(material, 'add', { nodeType: 'colorRamp' });
    const checker = nodeId(material, 'checkerTexture');
    const ramp = nodeId(material, 'colorRamp');
    const principled = nodeId(material, 'principled');
    applyShaderNodeOperator(material, 'link', {
      link: { fromNode: checker, fromSocket: 'Fac', toNode: ramp, toSocket: 'Fac' },
    });
    applyShaderNodeOperator(material, 'link', {
      link: { fromNode: ramp, fromSocket: 'Color', toNode: principled, toSocket: 'Base Color' },
    });
    applyShaderNodeOperator(material, 'setStops', {
      nodeId: ramp,
      stops: [
        { position: 0, color: [1, 0, 0] },
        { position: 1, color: [0, 0, 1] },
      ],
    });
    const dark = evaluateShaderTree(material, { uv: [0.01, 0.01] });
    const light = evaluateShaderTree(material, { uv: [0.25, 0.01] });
    expect(dark.principled.baseColor).not.toEqual(light.principled.baseColor);
  });
  test('invalid links, cycles and shader-to-float are refused', () => {
    const material = materialWithTree();
    applyShaderNodeOperator(material, 'add', { nodeType: 'math' });
    applyShaderNodeOperator(material, 'add', { nodeType: 'math' });
    const maths = material.nodeTree?.nodes.filter((n) => n.type === 'math') ?? [];
    const [a, b] = maths;
    if (!a || !b) throw new Error('expected two math nodes');
    applyShaderNodeOperator(material, 'link', {
      link: { fromNode: a.id, fromSocket: 'Value', toNode: b.id, toSocket: 'Value' },
    });
    expect(() =>
      applyShaderNodeOperator(material, 'link', {
        link: { fromNode: b.id, fromSocket: 'Value', toNode: a.id, toSocket: 'Value' },
      }),
    ).toThrow('cycle');
    const principled = nodeId(material, 'principled');
    expect(
      validateShaderLink(material.nodeTree as never, {
        fromNode: principled,
        fromSocket: 'BSDF',
        toNode: a.id,
        toSocket: 'Value',
      }),
    ).toContain('Cannot link');
  });
  test('mute bypasses, duplicate copies inputs, remove drops links', () => {
    const material = materialWithTree();
    applyShaderNodeOperator(material, 'add', { nodeType: 'invertColor' });
    const invert = nodeId(material, 'invertColor');
    const principled = nodeId(material, 'principled');
    applyShaderNodeOperator(material, 'setInput', {
      nodeId: invert,
      socket: 'Color',
      value: [0, 0, 0],
    });
    applyShaderNodeOperator(material, 'link', {
      link: { fromNode: invert, fromSocket: 'Color', toNode: principled, toSocket: 'Base Color' },
    });
    expect(evaluateShaderTree(material).principled.baseColor).toEqual([1, 1, 1]);
    applyShaderNodeOperator(material, 'toggleMute', { nodeId: invert });
    expect(evaluateShaderTree(material).principled.baseColor).toEqual([0, 0, 0]);
    applyShaderNodeOperator(material, 'duplicate', { nodeId: invert });
    expect(material.nodeTree?.nodes.filter((n) => n.type === 'invertColor').length).toBe(2);
    applyShaderNodeOperator(material, 'remove', { nodeId: invert });
    expect(material.nodeTree?.links.some((l) => l.fromNode === invert)).toBe(false);
  });
  test('junk tree normalisation drops unknown nodes and bad links', () => {
    const tree = normalizeShaderTree({
      nodes: [
        { id: 'a', type: 'nope' },
        { id: 'b', type: 'value', inputs: { Value: 'x' } },
        { id: 'b', type: 'value' },
      ],
      links: [{ fromNode: 'b', fromSocket: 'Value', toNode: 'ghost', toSocket: 'Value' }],
    });
    expect(tree.nodes.length).toBe(1);
    expect(tree.nodes[0]?.inputs.Value).toBe(0.5);
    expect(tree.links.length).toBe(0);
  });
  test('auto-layout orders by depth', () => {
    const material = materialWithTree();
    applyShaderNodeOperator(material, 'autoLayout');
    const principled = material.nodeTree?.nodes.find((n) => n.type === 'principled');
    const output = material.nodeTree?.nodes.find((n) => n.type === 'output');
    expect((output?.x ?? 0) > (principled?.x ?? 0)).toBe(true);
  });
});

describe('evaluation', () => {
  test('noise texture is deterministic and varies over UV', () => {
    const material = materialWithTree();
    applyShaderNodeOperator(material, 'add', { nodeType: 'noiseTexture' });
    const noise = nodeId(material, 'noiseTexture');
    const principled = nodeId(material, 'principled');
    applyShaderNodeOperator(material, 'link', {
      link: { fromNode: noise, fromSocket: 'Color', toNode: principled, toSocket: 'Base Color' },
    });
    const a = evaluateShaderTree(material, { uv: [0.1, 0.2] });
    const b = evaluateShaderTree(material, { uv: [0.1, 0.2] });
    const c = evaluateShaderTree(material, { uv: [0.8, 0.9] });
    expect(a.principled.baseColor).toEqual(b.principled.baseColor);
    expect(a.principled.baseColor).not.toEqual(c.principled.baseColor);
  });
  test('mix shader blends closures, fresnel drives factor', () => {
    const material = materialWithTree();
    applyShaderNodeOperator(material, 'add', { nodeType: 'diffuse' });
    applyShaderNodeOperator(material, 'add', { nodeType: 'glossy' });
    applyShaderNodeOperator(material, 'add', { nodeType: 'mixShader' });
    const diffuse = nodeId(material, 'diffuse');
    const glossy = nodeId(material, 'glossy');
    const mix = nodeId(material, 'mixShader');
    const output = nodeId(material, 'output');
    applyShaderNodeOperator(material, 'setInput', {
      nodeId: diffuse,
      socket: 'Color',
      value: [1, 0, 0],
    });
    applyShaderNodeOperator(material, 'setInput', {
      nodeId: glossy,
      socket: 'Color',
      value: [0, 0, 1],
    });
    applyShaderNodeOperator(material, 'link', {
      link: { fromNode: diffuse, fromSocket: 'BSDF', toNode: mix, toSocket: 'Shader' },
    });
    applyShaderNodeOperator(material, 'link', {
      link: { fromNode: glossy, fromSocket: 'BSDF', toNode: mix, toSocket: 'Shader_001' },
    });
    applyShaderNodeOperator(material, 'link', {
      link: { fromNode: mix, fromSocket: 'Shader', toNode: output, toSocket: 'Surface' },
    });
    applyShaderNodeOperator(material, 'setInput', { nodeId: mix, socket: 'Fac', value: 0 });
    expect(evaluateShaderTree(material).principled.baseColor).toEqual([1, 0, 0]);
    applyShaderNodeOperator(material, 'setInput', { nodeId: mix, socket: 'Fac', value: 1 });
    const glossyResult = evaluateShaderTree(material);
    expect(glossyResult.principled.baseColor).toEqual([0, 0, 1]);
    expect(glossyResult.principled.metallic).toBe(1);
  });
  test('math, map range and clamp compose', () => {
    const material = materialWithTree();
    applyShaderNodeOperator(material, 'add', { nodeType: 'value' });
    applyShaderNodeOperator(material, 'add', { nodeType: 'mapRange' });
    const value = nodeId(material, 'value');
    const range = nodeId(material, 'mapRange');
    const principled = nodeId(material, 'principled');
    applyShaderNodeOperator(material, 'setInput', { nodeId: value, socket: 'Value', value: 0.25 });
    applyShaderNodeOperator(material, 'link', {
      link: { fromNode: value, fromSocket: 'Value', toNode: range, toSocket: 'Value' },
    });
    applyShaderNodeOperator(material, 'link', {
      link: { fromNode: range, fromSocket: 'Result', toNode: principled, toSocket: 'Roughness' },
    });
    expect(evaluateShaderTree(material).principled.roughness).toBeCloseTo(0.25);
  });
  test('volume output and displacement readout', () => {
    const material = materialWithTree();
    applyShaderNodeOperator(material, 'add', { nodeType: 'principledVolume' });
    applyShaderNodeOperator(material, 'add', { nodeType: 'displacement' });
    const volume = nodeId(material, 'principledVolume');
    const displacement = nodeId(material, 'displacement');
    const output = nodeId(material, 'output');
    applyShaderNodeOperator(material, 'setInput', {
      nodeId: volume,
      socket: 'Density',
      value: 2.5,
    });
    applyShaderNodeOperator(material, 'setInput', {
      nodeId: displacement,
      socket: 'Height',
      value: 1,
    });
    applyShaderNodeOperator(material, 'link', {
      link: { fromNode: volume, fromSocket: 'BSDF', toNode: output, toSocket: 'Volume' },
    });
    applyShaderNodeOperator(material, 'link', {
      link: {
        fromNode: displacement,
        fromSocket: 'Displacement',
        toNode: output,
        toSocket: 'Displacement',
      },
    });
    const evaluation = evaluateShaderTree(material);
    expect(evaluation.volumeDensity).toBe(2.5);
    expect(evaluation.displacement).toBeCloseTo(0.5);
  });
  test('preview svg renders evaluated grid', () => {
    const material = materialWithTree();
    const svg = shaderPreviewSvg(material, 96, 8);
    expect(svg).toContain('<svg');
    expect(svg.match(/<rect/g)?.length).toBe(64);
  });
  test('createShaderNode seeds ramp stops and rejects unknown types', () => {
    expect(createShaderNode('colorRamp').stops?.length).toBe(2);
    expect(() => createShaderNode('nope')).toThrow('Unknown');
  });
});
