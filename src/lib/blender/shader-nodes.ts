import type {
  BlenderMaterial,
  BlenderNodeGroup,
  BlenderShaderLink,
  BlenderShaderNode,
  BlenderShaderNodeTree,
  BlenderSocketType,
  BlenderSocketValue,
  Vec3,
} from './scene-types';

/** Shader node catalogue + graph operators (slice 22, §8).
 * The catalogue is data: every node type declares typed sockets
 * with Blender defaults; evaluation lives in shader-evaluate.ts.
 * Graph edits validate socket existence, type compatibility and
 * acyclicity, and report plain errors. */

export interface ShaderSocketDef {
  name: string;
  type: BlenderSocketType;
  default?: BlenderSocketValue;
  panel?: string;
  tooltip?: string;
}
export interface ShaderNodeDef {
  type: string;
  label: string;
  category: string;
  inputs: ShaderSocketDef[];
  outputs: ShaderSocketDef[];
  props?: Record<string, string | number | boolean>;
  propOptions?: Record<string, string[]>;
}

const f = (name: string, d = 0): ShaderSocketDef => ({ name, type: 'float', default: d });
const c = (name: string, d: Vec3 = [0.8, 0.8, 0.8]): ShaderSocketDef => ({
  name,
  type: 'color',
  default: d,
});
const v = (name: string, d: Vec3 = [0, 0, 0]): ShaderSocketDef => ({
  name,
  type: 'vector',
  default: d,
});
const s = (name: string): ShaderSocketDef => ({ name, type: 'shader' });
const bsdf = (type: string, label: string, inputs: ShaderSocketDef[]): ShaderNodeDef => ({
  type,
  label,
  category: 'Shader',
  inputs,
  outputs: [s('BSDF')],
});

export const SHADER_NODE_CATALOGUE: ShaderNodeDef[] = [
  {
    type: 'output',
    label: 'Material Output',
    category: 'Output',
    inputs: [s('Surface'), s('Volume'), v('Displacement'), f('Thickness', 0)],
    outputs: [],
  },
  {
    type: 'principled',
    label: 'Principled BSDF',
    category: 'Shader',
    inputs: [
      c('Base Color'),
      f('Metallic'),
      f('Roughness', 0.5),
      f('IOR', 1.5),
      f('Alpha', 1),
      v('Normal', [0.5, 0.5, 1]),
      f('Weight', 1),
      f('Diffuse Roughness'),
      f('Subsurface Weight'),
      c('Subsurface Radius', [1, 0.2, 0.1]),
      f('Subsurface Scale', 0.05),
      f('Specular IOR Level', 0.5),
      c('Specular Tint', [1, 1, 1]),
      f('Anisotropic'),
      f('Anisotropic Rotation'),
      f('Transmission Weight'),
      f('Coat Weight'),
      f('Coat Roughness', 0.03),
      f('Coat IOR', 1.5),
      c('Coat Tint', [1, 1, 1]),
      f('Sheen Weight'),
      f('Sheen Roughness', 0.5),
      c('Sheen Tint', [1, 1, 1]),
      c('Emission Color', [0, 0, 0]),
      f('Emission Strength', 1),
      f('Thin Film Thickness'),
      f('Thin Film IOR', 1.33),
    ],
    outputs: [s('BSDF')],
  },
  bsdf('diffuse', 'Diffuse BSDF', [c('Color'), f('Roughness'), v('Normal', [0.5, 0.5, 1])]),
  bsdf('glossy', 'Glossy BSDF', [
    c('Color', [1, 1, 1]),
    f('Roughness', 0.2),
    v('Normal', [0.5, 0.5, 1]),
  ]),
  bsdf('glass', 'Glass BSDF', [
    c('Color', [1, 1, 1]),
    f('Roughness'),
    f('IOR', 1.45),
    v('Normal', [0.5, 0.5, 1]),
  ]),
  bsdf('refraction', 'Refraction BSDF', [
    c('Color', [1, 1, 1]),
    f('Roughness'),
    f('IOR', 1.45),
    v('Normal', [0.5, 0.5, 1]),
  ]),
  bsdf('transparent', 'Transparent BSDF', [c('Color', [1, 1, 1])]),
  bsdf('translucent', 'Translucent BSDF', [c('Color'), v('Normal', [0.5, 0.5, 1])]),
  bsdf('emission', 'Emission', [c('Color', [1, 1, 1]), f('Strength', 1)]),
  // World + light shading (slice 26, §8)
  {
    type: 'worldOutput',
    label: 'World Output',
    category: 'Output',
    inputs: [s('Surface'), s('Volume')],
    outputs: [],
  },
  {
    type: 'background',
    label: 'Background',
    category: 'Shader',
    inputs: [c('Color', [0.05, 0.05, 0.05]), f('Strength', 1)],
    outputs: [s('Background')],
  },
  {
    type: 'lightOutput',
    label: 'Light Output',
    category: 'Output',
    inputs: [s('Surface')],
    outputs: [],
  },
  {
    type: 'lightFalloff',
    label: 'Light Falloff',
    category: 'Color',
    inputs: [f('Strength', 100), f('Smooth')],
    outputs: [f('Quadratic'), f('Linear'), f('Constant')],
  },
  {
    type: 'iesTexture',
    label: 'IES Texture',
    category: 'Texture',
    inputs: [v('Vector')],
    outputs: [f('Fac')],
    props: { mode: 'internal', filepath: '' },
    propOptions: { mode: ['internal', 'external'] },
  },
  bsdf('holdout', 'Holdout', []),
  bsdf('toon', 'Toon BSDF', [c('Color'), f('Size', 0.5), f('Smooth'), v('Normal', [0.5, 0.5, 1])]),
  bsdf('velvet', 'Velvet BSDF', [c('Color'), f('Sigma', 1), v('Normal', [0.5, 0.5, 1])]),
  bsdf('sheen', 'Sheen BSDF', [
    c('Color', [1, 1, 1]),
    f('Roughness', 0.5),
    v('Normal', [0.5, 0.5, 1]),
  ]),
  bsdf('principledHair', 'Principled Hair BSDF', [
    c('Color'),
    f('Roughness', 0.3),
    f('Radial Roughness', 0.3),
    f('Coat', 0),
    f('IOR', 1.55),
  ]),
  bsdf('volumeAbsorption', 'Volume Absorption', [c('Color', [1, 1, 1]), f('Density', 1)]),
  bsdf('volumeScatter', 'Volume Scatter', [
    c('Color', [1, 1, 1]),
    f('Density', 1),
    f('Anisotropy'),
  ]),
  bsdf('principledVolume', 'Principled Volume', [
    c('Color', [0.5, 0.5, 0.5]),
    f('Density', 1),
    f('Anisotropy'),
    c('Absorption Color', [0, 0, 0]),
    c('Emission Color', [0, 0, 0]),
    f('Emission Strength'),
    f('Blackbody Intensity'),
    f('Temperature', 1000),
  ]),
  {
    type: 'mixShader',
    label: 'Mix Shader',
    category: 'Shader',
    inputs: [f('Fac', 0.5), s('Shader'), s('Shader_001')],
    outputs: [s('Shader')],
  },
  {
    type: 'addShader',
    label: 'Add Shader',
    category: 'Shader',
    inputs: [s('Shader'), s('Shader_001')],
    outputs: [s('Shader')],
  },
  // Input
  {
    type: 'textureCoordinate',
    label: 'Texture Coordinate',
    category: 'Input',
    inputs: [],
    outputs: [
      v('Generated'),
      v('Normal'),
      v('UV'),
      v('Object'),
      v('Camera'),
      v('Window'),
      v('Reflection'),
    ],
  },
  {
    type: 'geometry',
    label: 'Geometry',
    category: 'Input',
    inputs: [],
    outputs: [
      v('Position'),
      v('Normal'),
      v('Tangent'),
      v('True Normal'),
      v('Incoming'),
      f('Parametric'),
      f('Backfacing'),
      f('Pointiness'),
      v('Random Per Island'),
    ],
  },
  {
    type: 'fresnel',
    label: 'Fresnel',
    category: 'Input',
    inputs: [f('IOR', 1.45), v('Normal', [0.5, 0.5, 1])],
    outputs: [f('Fac')],
  },
  {
    type: 'layerWeight',
    label: 'Layer Weight',
    category: 'Input',
    inputs: [f('Blend', 0.5), v('Normal', [0.5, 0.5, 1])],
    outputs: [f('Fresnel'), f('Facing')],
  },
  {
    type: 'attribute',
    label: 'Attribute',
    category: 'Input',
    inputs: [],
    outputs: [c('Color'), f('Fac'), v('Vector')],
    props: { name: '' },
  },
  {
    type: 'vertexColor',
    label: 'Vertex Color',
    category: 'Input',
    inputs: [],
    outputs: [c('Color'), f('Alpha', 1)],
    props: { layer: '' },
  },
  {
    type: 'uvMap',
    label: 'UV Map',
    category: 'Input',
    inputs: [],
    outputs: [v('UV')],
    props: { map: '' },
  },
  {
    type: 'objectInfo',
    label: 'Object Info',
    category: 'Input',
    inputs: [],
    outputs: [
      v('Location'),
      c('Color'),
      f('Alpha', 1),
      f('Object Index'),
      f('Material Index'),
      f('Random'),
    ],
  },
  {
    type: 'cameraData',
    label: 'Camera Data',
    category: 'Input',
    inputs: [],
    outputs: [v('View Vector'), f('View Z Depth'), f('View Distance')],
  },
  {
    type: 'lightPath',
    label: 'Light Path',
    category: 'Input',
    inputs: [],
    outputs: [
      f('Is Camera Ray', 1),
      f('Is Shadow Ray'),
      f('Is Diffuse Ray'),
      f('Is Glossy Ray'),
      f('Is Singular Ray'),
      f('Is Reflection Ray'),
      f('Is Transmission Ray'),
      f('Ray Length'),
      f('Ray Depth'),
      f('Diffuse Depth'),
      f('Glossy Depth'),
      f('Transparent Depth'),
      f('Transmission Depth'),
    ],
  },
  {
    type: 'ambientOcclusion',
    label: 'Ambient Occlusion',
    category: 'Input',
    inputs: [f('Distance', 1), v('Normal', [0.5, 0.5, 1])],
    outputs: [c('Color'), f('AO', 1)],
  },
  {
    type: 'bevel',
    label: 'Bevel',
    category: 'Input',
    inputs: [f('Radius', 0.05), v('Normal', [0.5, 0.5, 1])],
    outputs: [v('Normal')],
  },
  {
    type: 'wireframe',
    label: 'Wireframe',
    category: 'Input',
    inputs: [f('Size', 0.01)],
    outputs: [f('Fac')],
    props: { usePixelSize: false },
  },
  {
    type: 'tangent',
    label: 'Tangent',
    category: 'Input',
    inputs: [],
    outputs: [v('Tangent')],
    props: { directionType: 'radial' },
    propOptions: { directionType: ['radial', 'uv'] },
  },
  // Texture
  {
    type: 'imageTexture',
    label: 'Image Texture',
    category: 'Texture',
    inputs: [v('Vector')],
    outputs: [c('Color'), f('Alpha', 1)],
    props: { image: '', colorSpace: 'sRGB', interpolation: 'linear', extension: 'repeat' },
    propOptions: {
      colorSpace: ['sRGB', 'linear', 'nonColor'],
      interpolation: ['linear', 'closest', 'cubic', 'smart'],
      extension: ['repeat', 'clip', 'extend', 'mirror'],
    },
  },
  {
    type: 'environmentTexture',
    label: 'Environment Texture',
    category: 'Texture',
    inputs: [v('Vector')],
    outputs: [c('Color')],
    props: { image: '' },
  },
  {
    type: 'skyTexture',
    label: 'Sky Texture',
    category: 'Texture',
    inputs: [v('Vector')],
    outputs: [c('Color')],
    props: {
      sunElevation: 0.26,
      sunRotation: 0,
      altitude: 0,
      airDensity: 1,
      dustDensity: 1,
      ozoneDensity: 1,
    },
  },
  {
    type: 'noiseTexture',
    label: 'Noise Texture',
    category: 'Texture',
    inputs: [
      v('Vector'),
      f('W'),
      f('Scale', 5),
      f('Detail', 2),
      f('Roughness', 0.5),
      f('Distortion'),
    ],
    outputs: [f('Fac'), c('Color')],
    props: { dimensions: '3D' },
    propOptions: { dimensions: ['1D', '2D', '3D', '4D'] },
  },
  {
    type: 'voronoiTexture',
    label: 'Voronoi Texture',
    category: 'Texture',
    inputs: [
      v('Vector'),
      f('W'),
      f('Scale', 5),
      f('Smoothness'),
      f('Exponent', 0.5),
      f('Randomness', 1),
    ],
    outputs: [f('Distance'), c('Color'), v('Position'), f('W')],
    props: { feature: 'F1', metric: 'euclidean' },
    propOptions: {
      feature: ['F1', 'F2', 'smoothF1', 'distanceToEdge', 'nSphereRadius'],
      metric: ['euclidean', 'manhattan', 'chebychev', 'minkowski'],
    },
  },
  {
    type: 'waveTexture',
    label: 'Wave Texture',
    category: 'Texture',
    inputs: [
      v('Vector'),
      f('Scale', 5),
      f('Distortion'),
      f('Detail', 2),
      f('Detail Scale', 1),
      f('Detail Roughness', 0.5),
      f('Phase Offset'),
    ],
    outputs: [c('Color'), f('Fac')],
    props: { waveType: 'bands', direction: 'x', profile: 'sine' },
    propOptions: {
      waveType: ['bands', 'rings'],
      direction: ['x', 'y', 'z', 'diagonal'],
      profile: ['sine', 'saw'],
    },
  },
  {
    type: 'magicTexture',
    label: 'Magic Texture',
    category: 'Texture',
    inputs: [v('Vector'), f('Scale', 5), f('Distortion', 1)],
    outputs: [c('Color'), f('Fac')],
    props: { depth: 2 },
  },
  {
    type: 'brickTexture',
    label: 'Brick Texture',
    category: 'Texture',
    inputs: [
      v('Vector'),
      c('Color1', [0.8, 0.8, 0.8]),
      c('Color2', [0.2, 0.2, 0.2]),
      c('Mortar', [0, 0, 0]),
      f('Scale', 5),
      f('Mortar Size', 0.02),
      f('Mortar Smooth', 0.1),
      f('Bias'),
      f('Brick Width', 0.5),
      f('Row Height', 0.25),
    ],
    outputs: [c('Color'), f('Fac')],
  },
  {
    type: 'checkerTexture',
    label: 'Checker Texture',
    category: 'Texture',
    inputs: [
      v('Vector'),
      c('Color1', [0.8, 0.8, 0.8]),
      c('Color2', [0.2, 0.2, 0.2]),
      f('Scale', 5),
    ],
    outputs: [c('Color'), f('Fac')],
  },
  {
    type: 'gradientTexture',
    label: 'Gradient Texture',
    category: 'Texture',
    inputs: [v('Vector')],
    outputs: [c('Color'), f('Fac')],
    props: { gradientType: 'linear' },
    propOptions: {
      gradientType: [
        'linear',
        'quadratic',
        'easing',
        'diagonal',
        'spherical',
        'quadraticSphere',
        'radial',
      ],
    },
  },
  {
    type: 'whiteNoiseTexture',
    label: 'White Noise Texture',
    category: 'Texture',
    inputs: [v('Vector'), f('W')],
    outputs: [f('Value'), c('Color')],
  },
  {
    type: 'gaborTexture',
    label: 'Gabor Texture',
    category: 'Texture',
    inputs: [
      v('Vector'),
      f('Scale', 5),
      f('Frequency', 5),
      f('Anisotropy', 1),
      f('Orientation'),
      f('Phase Offset', 0.25),
    ],
    outputs: [f('Value'), f('Phase'), c('Color')],
  },
  // Color
  {
    type: 'mixColor',
    label: 'Mix Color',
    category: 'Color',
    inputs: [f('Fac', 0.5), c('A', [0.5, 0.5, 0.5]), c('B', [0.5, 0.5, 0.5])],
    outputs: [c('Result')],
    props: { blendType: 'mix', clampFactor: true },
    propOptions: {
      blendType: [
        'mix',
        'multiply',
        'screen',
        'overlay',
        'darken',
        'lighten',
        'add',
        'subtract',
        'difference',
        'softLight',
        'linearLight',
        'divide',
        'hue',
        'saturation',
        'color',
        'value',
      ],
    },
  },
  {
    type: 'colorRamp',
    label: 'Color Ramp',
    category: 'Color',
    inputs: [f('Fac', 0.5)],
    outputs: [c('Color'), f('Alpha', 1)],
    props: { interpolation: 'linear' },
    propOptions: { interpolation: ['linear', 'constant', 'ease', 'bSpline', 'cardinal'] },
  },
  {
    type: 'hueSaturation',
    label: 'Hue/Saturation',
    category: 'Color',
    inputs: [f('Hue', 0.5), f('Saturation', 1), f('Value', 1), f('Fac', 1), c('Color')],
    outputs: [c('Color')],
  },
  {
    type: 'brightContrast',
    label: 'Bright/Contrast',
    category: 'Color',
    inputs: [c('Color'), f('Bright'), f('Contrast')],
    outputs: [c('Color')],
  },
  {
    type: 'gamma',
    label: 'Gamma',
    category: 'Color',
    inputs: [c('Color'), f('Gamma', 1)],
    outputs: [c('Color')],
  },
  {
    type: 'invertColor',
    label: 'Invert Color',
    category: 'Color',
    inputs: [f('Fac', 1), c('Color')],
    outputs: [c('Color')],
  },
  {
    type: 'rgbCurves',
    label: 'RGB Curves',
    category: 'Color',
    inputs: [f('Fac', 1), c('Color')],
    outputs: [c('Color')],
    props: { lift: 0, gamma: 1, gain: 1 },
  },
  {
    type: 'combineColor',
    label: 'Combine Color',
    category: 'Color',
    inputs: [f('Red'), f('Green'), f('Blue')],
    outputs: [c('Color')],
  },
  {
    type: 'separateColor',
    label: 'Separate Color',
    category: 'Color',
    inputs: [c('Color')],
    outputs: [f('Red'), f('Green'), f('Blue')],
  },
  { type: 'rgb', label: 'RGB', category: 'Input', inputs: [c('Color')], outputs: [c('Color')] },
  {
    type: 'value',
    label: 'Value',
    category: 'Input',
    inputs: [f('Value', 0.5)],
    outputs: [f('Value')],
  },
  // Converter
  {
    type: 'math',
    label: 'Math',
    category: 'Converter',
    inputs: [f('Value', 0.5), f('Value_001', 0.5), f('Value_002', 0.5)],
    outputs: [f('Value')],
    props: { operation: 'add', useClamp: false },
    propOptions: {
      operation: [
        'add',
        'subtract',
        'multiply',
        'divide',
        'multiplyAdd',
        'power',
        'logarithm',
        'sqrt',
        'inverseSqrt',
        'absolute',
        'exponent',
        'minimum',
        'maximum',
        'lessThan',
        'greaterThan',
        'sign',
        'compare',
        'smoothMinimum',
        'smoothMaximum',
        'round',
        'floor',
        'ceil',
        'truncate',
        'fraction',
        'modulo',
        'wrap',
        'snap',
        'pingPong',
        'sine',
        'cosine',
        'tangent',
        'arcsine',
        'arccosine',
        'arctangent',
        'arctan2',
        'hyperbolicSine',
        'hyperbolicCosine',
        'hyperbolicTangent',
        'toRadians',
        'toDegrees',
      ],
    },
  },
  {
    type: 'vectorMath',
    label: 'Vector Math',
    category: 'Converter',
    inputs: [v('Vector'), v('Vector_001'), f('Scale', 1)],
    outputs: [v('Vector'), f('Value')],
    props: { operation: 'add' },
    propOptions: {
      operation: [
        'add',
        'subtract',
        'multiply',
        'divide',
        'crossProduct',
        'project',
        'reflect',
        'refract',
        'faceForward',
        'dotProduct',
        'distance',
        'length',
        'scale',
        'normalize',
        'absolute',
        'minimum',
        'maximum',
        'floor',
        'ceil',
        'fraction',
        'modulo',
        'wrap',
        'snap',
        'sine',
        'cosine',
        'tangent',
      ],
    },
  },
  {
    type: 'mapRange',
    label: 'Map Range',
    category: 'Converter',
    inputs: [
      f('Value'),
      f('From Min'),
      f('From Max', 1),
      f('To Min'),
      f('To Max', 1),
      f('Steps', 4),
    ],
    outputs: [f('Result')],
    props: { interpolationType: 'linear', clamp: true },
    propOptions: { interpolationType: ['linear', 'stepped', 'smoothstep', 'smootherstep'] },
  },
  {
    type: 'clamp',
    label: 'Clamp',
    category: 'Converter',
    inputs: [f('Value'), f('Min'), f('Max', 1)],
    outputs: [f('Result')],
    props: { clampType: 'minMax' },
    propOptions: { clampType: ['minMax', 'range'] },
  },
  {
    type: 'rgbToBw',
    label: 'RGB to BW',
    category: 'Converter',
    inputs: [c('Color')],
    outputs: [f('Val')],
  },
  {
    type: 'blackbody',
    label: 'Blackbody',
    category: 'Converter',
    inputs: [f('Temperature', 1500)],
    outputs: [c('Color')],
  },
  {
    type: 'wavelength',
    label: 'Wavelength',
    category: 'Converter',
    inputs: [f('Wavelength', 500)],
    outputs: [c('Color')],
  },
  {
    type: 'floatCurve',
    label: 'Float Curve',
    category: 'Converter',
    inputs: [f('Fac', 1), f('Value')],
    outputs: [f('Value')],
    props: { lift: 0, gamma: 1, gain: 1 },
  },
  {
    type: 'combineXYZ',
    label: 'Combine XYZ',
    category: 'Converter',
    inputs: [f('X'), f('Y'), f('Z')],
    outputs: [v('Vector')],
  },
  {
    type: 'separateXYZ',
    label: 'Separate XYZ',
    category: 'Converter',
    inputs: [v('Vector')],
    outputs: [f('X'), f('Y'), f('Z')],
  },
  // Vector
  {
    type: 'mapping',
    label: 'Mapping',
    category: 'Vector',
    inputs: [v('Vector'), v('Location'), v('Rotation'), v('Scale', [1, 1, 1])],
    outputs: [v('Vector')],
    props: { mappingType: 'point' },
    propOptions: { mappingType: ['point', 'texture', 'vector', 'normal'] },
  },
  {
    type: 'bump',
    label: 'Bump',
    category: 'Vector',
    inputs: [f('Strength', 1), f('Distance', 1), f('Height'), v('Normal', [0.5, 0.5, 1])],
    outputs: [v('Normal')],
    props: { invert: false },
  },
  {
    type: 'normalMap',
    label: 'Normal Map',
    category: 'Vector',
    inputs: [f('Strength', 1), c('Color', [0.5, 0.5, 1])],
    outputs: [v('Normal')],
    props: { space: 'tangent', uvMap: '' },
    propOptions: { space: ['tangent', 'object', 'world', 'blenderObject', 'blenderWorld'] },
  },
  {
    type: 'displacement',
    label: 'Displacement',
    category: 'Vector',
    inputs: [f('Height'), f('Midlevel', 0.5), f('Scale', 1), v('Normal', [0.5, 0.5, 1])],
    outputs: [v('Displacement')],
    props: { space: 'object' },
    propOptions: { space: ['object', 'world'] },
  },
  {
    type: 'vectorDisplacement',
    label: 'Vector Displacement',
    category: 'Vector',
    inputs: [v('Vector'), f('Midlevel'), f('Scale', 1)],
    outputs: [v('Displacement')],
    props: { space: 'tangent' },
    propOptions: { space: ['tangent', 'object', 'world'] },
  },
  {
    type: 'vectorRotate',
    label: 'Vector Rotate',
    category: 'Vector',
    inputs: [v('Vector'), v('Center'), v('Axis', [0, 0, 1]), f('Angle'), v('Rotation')],
    outputs: [v('Vector')],
    props: { rotationType: 'axisAngle', invert: false },
    propOptions: { rotationType: ['axisAngle', 'xAxis', 'yAxis', 'zAxis', 'euler'] },
  },
  {
    type: 'vectorTransform',
    label: 'Vector Transform',
    category: 'Vector',
    inputs: [v('Vector')],
    outputs: [v('Vector')],
    props: { convertFrom: 'world', convertTo: 'object', vectorType: 'point' },
    propOptions: {
      convertFrom: ['world', 'object', 'camera'],
      convertTo: ['world', 'object', 'camera'],
      vectorType: ['point', 'vector', 'normal'],
    },
  },
  {
    type: 'normal',
    label: 'Normal',
    category: 'Vector',
    inputs: [v('Normal', [0, 0, 1])],
    outputs: [v('Normal'), f('Dot')],
  },
  // Layout / misc
  {
    type: 'reroute',
    label: 'Reroute',
    category: 'Layout',
    inputs: [c('Input')],
    outputs: [c('Output')],
  },
  {
    type: 'frame',
    label: 'Frame',
    category: 'Layout',
    inputs: [],
    outputs: [],
    props: { label: 'Frame' },
  },
  {
    type: 'group',
    label: 'Group',
    category: 'Group',
    inputs: [],
    outputs: [],
    props: { groupId: '' },
  },
  {
    type: 'groupInput',
    label: 'Group Input',
    category: 'Group',
    inputs: [],
    outputs: [],
  },
  {
    type: 'groupOutput',
    label: 'Group Output',
    category: 'Group',
    inputs: [],
    outputs: [],
  },
  {
    type: 'script',
    label: 'Script (OSL status)',
    category: 'Shader',
    inputs: [c('Color')],
    outputs: [c('Color')],
    props: { script: '' },
  },
];

export function shaderNodeDef(type: string): ShaderNodeDef | undefined {
  return SHADER_NODE_CATALOGUE.find((d) => d.type === type);
}

/** Dynamic definition for group nodes (slice 25): a `group`
 * instance takes its sockets from the referenced data-block's
 * interface; `groupInput`/`groupOutput` inside a group tree take
 * theirs from the owning group (passed as a one-element context or
 * via `owner`). Returns undefined for a group instance whose
 * data-block is missing, so callers can preserve its stored data. */
export function shaderNodeDefFor(
  node: Pick<BlenderShaderNode, 'type' | 'props'>,
  groups: BlenderNodeGroup[] = [],
  owner?: BlenderNodeGroup,
): ShaderNodeDef | undefined {
  if (node.type === 'group') {
    const group = groups.find((g) => g.id === node.props.groupId);
    if (!group) return undefined;
    return {
      type: 'group',
      label: group.name,
      category: 'Group',
      inputs: group.interface.inputs.map((socket) => ({ ...socket })),
      outputs: group.interface.outputs.map((socket) => ({ ...socket })),
      props: { groupId: group.id },
    };
  }
  if (node.type === 'groupInput' || node.type === 'groupOutput') {
    if (!owner) return shaderNodeDef(node.type);
    return node.type === 'groupInput'
      ? {
          type: 'groupInput',
          label: 'Group Input',
          category: 'Group',
          inputs: [],
          outputs: owner.interface.inputs.map((socket) => ({ ...socket })),
        }
      : {
          type: 'groupOutput',
          label: 'Group Output',
          category: 'Group',
          inputs: owner.interface.outputs.map((socket) => ({ ...socket })),
          outputs: [],
        };
  }
  return shaderNodeDef(node.type);
}

export function searchShaderNodes(query: string): ShaderNodeDef[] {
  const q = query.trim().toLowerCase();
  const addable = SHADER_NODE_CATALOGUE.filter(
    (d) => d.type !== 'group' && d.type !== 'groupInput' && d.type !== 'groupOutput',
  );
  if (!q) return addable;
  return addable.filter(
    (d) =>
      d.label.toLowerCase().includes(q) ||
      d.category.toLowerCase().includes(q) ||
      d.type.toLowerCase().includes(q),
  );
}

const clampNum = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;

function socketValue(value: unknown, def: ShaderSocketDef): BlenderSocketValue {
  if (def.type === 'float') {
    const ranged = def as ShaderSocketDef & { min?: number; max?: number };
    return clampNum(value, ranged.min ?? -1e6, ranged.max ?? 1e6, (def.default as number) ?? 0);
  }
  const d = (def.default as Vec3) ?? [0, 0, 0];
  if (!Array.isArray(value)) return [...d] as Vec3;
  return [0, 1, 2].map((i) => clampNum(value[i], -1e6, 1e6, d[i] as number)) as Vec3;
}

export function normalizeShaderNode(
  value: unknown,
  index = 0,
  groups: BlenderNodeGroup[] = [],
  owner?: BlenderNodeGroup,
): BlenderShaderNode | null {
  const raw = (value ?? {}) as Partial<BlenderShaderNode>;
  const baseDef = typeof raw.type === 'string' ? shaderNodeDef(raw.type) : undefined;
  if (!baseDef) return null;
  const def =
    shaderNodeDefFor(
      { type: baseDef.type, props: (raw.props ?? {}) as BlenderShaderNode['props'] },
      groups,
      owner,
    ) ?? baseDef;
  const inputs: Record<string, BlenderSocketValue> = {};
  for (const socket of def.inputs) {
    if (socket.type !== 'shader')
      inputs[socket.name] = socketValue(raw.inputs?.[socket.name], socket);
  }
  // A group instance whose data-block is missing keeps its stored
  // input values verbatim, so re-adding the group restores them.
  if (baseDef.type === 'group' && def.inputs.length === 0) {
    for (const [name, stored] of Object.entries(raw.inputs ?? {}).slice(0, 64)) {
      inputs[name.slice(0, 100)] =
        typeof stored === 'number'
          ? clampNum(stored, -1e6, 1e6, 0)
          : socketValue(stored, c(name, [0, 0, 0]));
    }
  }
  const props: Record<string, string | number | boolean> = { ...(def.props ?? {}) };
  for (const [key, val] of Object.entries(raw.props ?? {})) {
    if (typeof val === 'string') props[key] = val.slice(0, 500);
    else if (typeof val === 'number' && Number.isFinite(val)) props[key] = val;
    else if (typeof val === 'boolean') props[key] = val;
  }
  const stops = Array.isArray(raw.stops)
    ? raw.stops
        .slice(0, 32)
        .map((stop) => ({
          position: clampNum(stop?.position, 0, 1, 0),
          color: socketValue(stop?.color, c('stop', [0, 0, 0])) as Vec3,
        }))
        .sort((a, b) => a.position - b.position)
    : undefined;
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id.slice(0, 100) : `node:${index}`,
    type: baseDef.type,
    name:
      typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 100) : def.label,
    x: clampNum(raw.x, -10000, 10000, index * 220),
    y: clampNum(raw.y, -10000, 10000, 0),
    ...(raw.muted === true ? { muted: true } : {}),
    inputs,
    props,
    ...(stops && stops.length >= 2 ? { stops } : {}),
  };
}

/** Junk-tolerant tree normalisation: unknown nodes dropped,
 * duplicate ids dropped, links to missing nodes/sockets or with
 * incompatible types dropped, one link per input socket. */
export function normalizeShaderTree(
  value: unknown,
  groups: BlenderNodeGroup[] = [],
  owner?: BlenderNodeGroup,
): BlenderShaderNodeTree {
  const raw = (value ?? {}) as Partial<BlenderShaderNodeTree>;
  const nodes: BlenderShaderNode[] = [];
  const seen = new Set<string>();
  for (const [index, item] of (Array.isArray(raw.nodes) ? raw.nodes : []).slice(0, 512).entries()) {
    const node = normalizeShaderNode(item, index, groups, owner);
    if (!node || seen.has(node.id)) continue;
    seen.add(node.id);
    nodes.push(node);
  }
  const links: BlenderShaderLink[] = [];
  const usedInputs = new Set<string>();
  for (const [index, item] of (Array.isArray(raw.links) ? raw.links : [])
    .slice(0, 2048)
    .entries()) {
    const link = item as Partial<BlenderShaderLink>;
    if (
      typeof link.fromNode !== 'string' ||
      typeof link.toNode !== 'string' ||
      typeof link.fromSocket !== 'string' ||
      typeof link.toSocket !== 'string'
    )
      continue;
    const key = `${link.toNode}:${link.toSocket}`;
    if (usedInputs.has(key)) continue;
    const check = validateShaderLink(
      { nodes, links },
      link as BlenderShaderLink,
      true,
      groups,
      owner,
    );
    if (check) continue;
    usedInputs.add(key);
    links.push({
      id: typeof link.id === 'string' && link.id ? link.id.slice(0, 100) : `link:${index}`,
      fromNode: link.fromNode,
      fromSocket: link.fromSocket,
      toNode: link.toNode,
      toSocket: link.toSocket,
    });
  }
  return { nodes, links };
}

export function socketsCompatible(from: BlenderSocketType, to: BlenderSocketType): boolean {
  if (from === 'shader' || to === 'shader') return from === to;
  return true; // float/color/vector convert implicitly, as in Blender
}

/** Returns a plain error message, or null when the link is valid. */
export function validateShaderLink(
  tree: BlenderShaderNodeTree,
  link: Omit<BlenderShaderLink, 'id'>,
  skipCycle = false,
  groups: BlenderNodeGroup[] = [],
  owner?: BlenderNodeGroup,
): string | null {
  const from = tree.nodes.find((n) => n.id === link.fromNode);
  const to = tree.nodes.find((n) => n.id === link.toNode);
  if (!from || !to) return 'Link endpoint node not found';
  if (from.id === to.id) return 'A node cannot link to itself';
  const fromDef = shaderNodeDefFor(from, groups, owner);
  const toDef = shaderNodeDefFor(to, groups, owner);
  // Unresolvable group sockets (missing data-block, or group in/out
  // without owner context) keep the link; expansion drops it.
  if (!fromDef || !toDef) return null;
  if ((from.type === 'groupInput' || from.type === 'groupOutput') && !owner && groups.length === 0)
    return null;
  if ((to.type === 'groupInput' || to.type === 'groupOutput') && !owner && groups.length === 0)
    return null;
  const fromSocket = fromDef.outputs.find((s) => s.name === link.fromSocket);
  const toSocket = toDef.inputs.find((s) => s.name === link.toSocket);
  if (!fromSocket) return `Node ${from.name} has no output ${link.fromSocket}`;
  if (!toSocket) return `Node ${to.name} has no input ${link.toSocket}`;
  if (!socketsCompatible(fromSocket.type, toSocket.type))
    return `Cannot link ${fromSocket.type} output to ${toSocket.type} input`;
  if (!skipCycle && reaches(tree, to.id, from.id)) return 'Link would create a cycle';
  return null;
}

function reaches(tree: BlenderShaderNodeTree, start: string, target: string): boolean {
  const queue = [start];
  const seen = new Set<string>();
  while (queue.length) {
    const id = queue.pop() as string;
    if (id === target) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const link of tree.links) if (link.fromNode === id) queue.push(link.toNode);
  }
  return false;
}

let nodeCounter = 0;
export function createShaderNode(type: string, x = 0, y = 0, id?: string): BlenderShaderNode {
  const def = shaderNodeDef(type);
  if (!def) throw new Error(`Unknown shader node type ${type}`);
  nodeCounter += 1;
  const node = normalizeShaderNode(
    { id: id ?? `node:${type}:${Date.now().toString(36)}:${nodeCounter}`, type, x, y },
    nodeCounter,
  ) as BlenderShaderNode;
  if (type === 'colorRamp')
    node.stops = [
      { position: 0, color: [0, 0, 0] },
      { position: 1, color: [1, 1, 1] },
    ];
  return node;
}

/** Default tree for a material: Principled (seeded from the
 * material's Principled values) into Material Output. */
export function defaultShaderTree(material: BlenderMaterial): BlenderShaderNodeTree {
  const p = material.principled;
  const principled = createShaderNode('principled', 0, 0, 'node:principled');
  principled.inputs = {
    ...principled.inputs,
    'Base Color': p.baseColor,
    Metallic: p.metallic,
    Roughness: p.roughness,
    IOR: p.ior,
    Alpha: p.alpha,
    Normal: p.normal,
    Weight: p.weight,
    'Diffuse Roughness': p.diffuseRoughness,
    'Subsurface Weight': p.subsurfaceWeight,
    'Subsurface Radius': p.subsurfaceRadius,
    'Subsurface Scale': p.subsurfaceScale,
    'Specular IOR Level': p.specularIorLevel,
    'Specular Tint': p.specularTint,
    Anisotropic: p.anisotropic,
    'Anisotropic Rotation': p.anisotropicRotation,
    'Transmission Weight': p.transmissionWeight,
    'Coat Weight': p.coatWeight,
    'Coat Roughness': p.coatRoughness,
    'Coat IOR': p.coatIor,
    'Coat Tint': p.coatTint,
    'Sheen Weight': p.sheenWeight,
    'Sheen Roughness': p.sheenRoughness,
    'Sheen Tint': p.sheenTint,
    'Emission Color': p.emissionColor,
    'Emission Strength': p.emissionStrength,
    'Thin Film Thickness': p.thinFilmThickness,
    'Thin Film IOR': p.thinFilmIor,
  };
  const output = createShaderNode('output', 320, 0, 'node:output');
  return {
    nodes: [principled, output],
    links: [
      {
        id: 'link:surface',
        fromNode: principled.id,
        fromSocket: 'BSDF',
        toNode: output.id,
        toSocket: 'Surface',
      },
    ],
  };
}

export type ShaderNodeOperator =
  | 'add'
  | 'remove'
  | 'duplicate'
  | 'toggleMute'
  | 'link'
  | 'unlink'
  | 'setInput'
  | 'setProp'
  | 'setStops'
  | 'move'
  | 'rename'
  | 'autoLayout'
  | 'reset';

export interface ShaderNodeOperatorOptions {
  /** Internal: tree seeded on reset / first edit for world + light
   * holders (materials seed from Principled instead). */
  defaultTree?: BlenderShaderNodeTree;
  nodeId?: string;
  nodeType?: string;
  groupId?: string;
  x?: number;
  y?: number;
  name?: string;
  socket?: string;
  value?: BlenderSocketValue;
  prop?: string;
  propValue?: string | number | boolean;
  stops?: Array<{ position: number; color: Vec3 }>;
  link?: Omit<BlenderShaderLink, 'id'>;
  linkId?: string;
}

/** Applies one graph edit in place; throws plain errors. */
export function applyShaderNodeOperator(
  material: BlenderMaterial | { nodeTree?: BlenderShaderNodeTree | undefined },
  operator: ShaderNodeOperator,
  options: ShaderNodeOperatorOptions = {},
  groups: BlenderNodeGroup[] = [],
  owner?: BlenderNodeGroup,
): BlenderShaderNodeTree {
  if (operator === 'reset' || !material.nodeTree) {
    material.nodeTree =
      options.defaultTree ??
      ('principled' in material ? defaultShaderTree(material) : { nodes: [], links: [] });
    if (operator === 'reset') return material.nodeTree;
  }
  const tree = normalizeShaderTree(material.nodeTree, groups, owner);
  material.nodeTree = tree;
  const node = options.nodeId ? tree.nodes.find((n) => n.id === options.nodeId) : undefined;
  const requireNode = () => {
    if (!node) throw new Error('Shader node not found');
    return node;
  };
  switch (operator) {
    case 'add': {
      const created = createShaderNode(
        options.nodeType ?? 'principled',
        options.x ?? tree.nodes.length * 40,
        options.y ?? tree.nodes.length * 30,
      );
      if (created.type === 'group') {
        const group = groups.find((g) => g.id === options.groupId);
        if (!group) throw new Error('Node group not found');
        created.name = group.name;
        created.props = { groupId: group.id };
        created.inputs = {};
        for (const socket of group.interface.inputs) {
          if (socket.type !== 'shader')
            created.inputs[socket.name] = socketValue(socket.default, socket);
        }
      }
      tree.nodes.push(created);
      break;
    }
    case 'remove': {
      const target = requireNode();
      tree.nodes = tree.nodes.filter((n) => n.id !== target.id);
      tree.links = tree.links.filter((l) => l.fromNode !== target.id && l.toNode !== target.id);
      break;
    }
    case 'duplicate': {
      const target = requireNode();
      const copy = createShaderNode(target.type, target.x + 40, target.y + 40);
      copy.name = `${target.name} copy`;
      copy.inputs = structuredClone(target.inputs);
      copy.props = { ...target.props };
      if (target.stops) copy.stops = structuredClone(target.stops);
      tree.nodes.push(copy);
      break;
    }
    case 'toggleMute': {
      const target = requireNode();
      target.muted = target.muted ? undefined : true;
      break;
    }
    case 'link': {
      if (!options.link) throw new Error('Link endpoints required');
      const error = validateShaderLink(tree, options.link, false, groups, owner);
      if (error) throw new Error(error);
      tree.links = tree.links.filter(
        (l) => !(l.toNode === options.link?.toNode && l.toSocket === options.link?.toSocket),
      );
      nodeCounter += 1;
      tree.links.push({ id: `link:${Date.now().toString(36)}:${nodeCounter}`, ...options.link });
      break;
    }
    case 'unlink': {
      const before = tree.links.length;
      tree.links = tree.links.filter(
        (l) =>
          l.id !== options.linkId &&
          !(
            options.nodeId &&
            options.socket &&
            l.toNode === options.nodeId &&
            l.toSocket === options.socket
          ),
      );
      if (tree.links.length === before) throw new Error('Link not found');
      break;
    }
    case 'setInput': {
      const target = requireNode();
      const def = shaderNodeDefFor(target, groups, owner);
      const socket = def?.inputs.find((s) => s.name === options.socket);
      if (!socket || socket.type === 'shader') throw new Error('Input socket not editable');
      target.inputs[socket.name] = socketValue(options.value, socket);
      break;
    }
    case 'setProp': {
      const target = requireNode();
      if (!options.prop || options.propValue === undefined) throw new Error('Property required');
      const allowed = shaderNodeDef(target.type)?.propOptions?.[options.prop];
      if (allowed && !allowed.includes(String(options.propValue)))
        throw new Error(`Invalid ${options.prop} value`);
      target.props[options.prop] =
        typeof options.propValue === 'string' ? options.propValue.slice(0, 500) : options.propValue;
      break;
    }
    case 'setStops': {
      const target = requireNode();
      if (!options.stops || options.stops.length < 2) throw new Error('Ramp needs two stops');
      target.stops = options.stops
        .slice(0, 32)
        .map((stop) => ({
          position: clampNum(stop.position, 0, 1, 0),
          color: socketValue(stop.color, c('stop', [0, 0, 0])) as Vec3,
        }))
        .sort((a, b) => a.position - b.position);
      break;
    }
    case 'move': {
      const target = requireNode();
      target.x = clampNum(options.x, -10000, 10000, target.x);
      target.y = clampNum(options.y, -10000, 10000, target.y);
      break;
    }
    case 'rename': {
      const target = requireNode();
      if (!options.name?.trim()) throw new Error('Name required');
      target.name = options.name.trim().slice(0, 100);
      break;
    }
    case 'autoLayout': {
      const depth = new Map<string, number>();
      const visit = (id: string, seen: Set<string>): number => {
        if (depth.has(id)) return depth.get(id) as number;
        if (seen.has(id)) return 0;
        seen.add(id);
        const incoming = tree.links.filter((l) => l.toNode === id);
        const value = incoming.length
          ? Math.max(...incoming.map((l) => visit(l.fromNode, seen) + 1))
          : 0;
        depth.set(id, value);
        return value;
      };
      const rows = new Map<number, number>();
      for (const item of tree.nodes) {
        const d = visit(item.id, new Set());
        const row = rows.get(d) ?? 0;
        rows.set(d, row + 1);
        item.x = d * 260;
        item.y = row * 180;
      }
      break;
    }
    default:
      break;
  }
  material.nodeTree = normalizeShaderTree(tree, groups, owner);
  return material.nodeTree;
}
