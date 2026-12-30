import { spec } from './spec';

export interface CompositorNodeSpec {
  type: string;
  category: 'input' | 'colour' | 'filter' | 'vector' | 'converter' | 'output';
  inputs: string[];
  outputs: string[];
  implemented: boolean;
}

export const COMPOSITOR_CATALOGUE: CompositorNodeSpec[] = [
  spec('renderLayers', 'input', []),
  spec('image', 'input', []),
  spec('movieClip', 'input', [], false),
  spec('mask', 'input', [], false),
  spec('rgb', 'input', []),
  spec('value', 'input', []),
  spec('time', 'input', []),
  spec('sceneTime', 'input', []),
  spec('bokehImage', 'input', [], false),
  spec('texture', 'input', [], false),
  spec('alphaOver', 'colour', ['background', 'foreground', 'factor']),
  spec('colourBalance', 'colour', ['image']),
  spec('colourCorrection', 'colour', ['image']),
  spec('curves', 'colour', ['image']),
  spec('hueCorrect', 'colour', ['image'], false),
  spec('hueSaturationValue', 'colour', ['image']),
  spec('invert', 'colour', ['image']),
  spec('mix', 'colour', ['a', 'b', 'factor']),
  spec('tonemap', 'colour', ['image']),
  spec('zCombine', 'colour', ['a', 'b'], false),
  spec('combineColour', 'colour', ['r', 'g', 'b', 'a']),
  spec('separateColour', 'colour', ['image']),
  spec('setAlpha', 'colour', ['image', 'alpha']),
  spec('premultiplyKey', 'colour', ['image']),
  spec('bilateralBlur', 'filter', ['image'], false),
  spec('blur', 'filter', ['image']),
  spec('bokehBlur', 'filter', ['image'], false),
  spec('defocus', 'filter', ['image'], false),
  spec('denoise', 'filter', ['image'], false),
  spec('despeckle', 'filter', ['image'], false),
  spec('dilateErode', 'filter', ['image']),
  spec('directionalBlur', 'filter', ['image'], false),
  spec('filter', 'filter', ['image'], false),
  spec('glare', 'filter', ['image']),
  spec('inpaint', 'filter', ['image'], false),
  spec('kuwahara', 'filter', ['image'], false),
  spec('pixelate', 'filter', ['image']),
  spec('sunBeams', 'filter', ['image'], false),
  spec('vectorBlur', 'filter', ['image'], false),
  spec('antiAliasing', 'filter', ['image'], false),
  spec('mapUv', 'vector', ['image'], false),
  spec('mapValue', 'vector', ['value']),
  spec('normal', 'vector', ['image'], false),
  spec('normalise', 'vector', ['image']),
  spec('vectorCurves', 'vector', ['image'], false),
  spec('combineXyz', 'vector', ['x', 'y', 'z']),
  spec('separateXyz', 'vector', ['image']),
  spec('mapRange', 'vector', ['value']),
  spec('rotate', 'vector', ['image']),
  spec('scale', 'vector', ['image']),
  spec('translate', 'vector', ['image']),
  spec('transform', 'vector', ['image']),
  spec('flip', 'vector', ['image']),
  spec('crop', 'vector', ['image']),
  spec('lensDistortion', 'vector', ['image'], false),
  spec('movieDistortion', 'vector', ['image'], false),
  spec('planeTrackDeform', 'vector', ['image'], false),
  spec('cornerPin', 'vector', ['image'], false),
  spec('displace', 'vector', ['image'], false),
  spec('idMask', 'vector', ['image'], false),
  spec('cryptomatte', 'vector', ['image'], false),
  spec('doubleEdgeMask', 'vector', ['image'], false),
  spec('boxMask', 'vector', ['image'], false),
  spec('ellipseMask', 'vector', ['image'], false),
  spec('keying', 'vector', ['image'], false),
  spec('keyingScreen', 'vector', ['image'], false),
  spec('colourSpill', 'vector', ['image'], false),
  spec('channelKey', 'vector', ['image'], false),
  spec('chromaKey', 'vector', ['image'], false),
  spec('colourKey', 'vector', ['image'], false),
  spec('differenceKey', 'vector', ['image'], false),
  spec('distanceKey', 'vector', ['image'], false),
  spec('luminanceKey', 'vector', ['image'], false),
  spec('math', 'converter', ['a', 'b']),
  spec('switch', 'converter', ['a', 'b']),
  spec('alphaConvert', 'converter', ['image']),
  spec('colourRamp', 'converter', ['factor']),
  spec('rgbToBw', 'converter', ['image']),
  spec('composite', 'output', ['image']),
  spec('viewer', 'output', ['image']),
  spec('fileOutput', 'output', ['image']),
  spec('splitViewer', 'output', ['a', 'b']),
];

export interface CompositorBuffer {
  width: number;
  height: number;
  /** RGBA float pixels, row-major. */
  data: Float32Array;
}

export interface CompositorEvaluation {
  width: number;
  height: number;
  meanColor: [number, number, number, number];
  minValue: number;
  maxValue: number;
  evaluatedNodes: string[];
  warnings: string[];
  /** Output buffer (not serialised by procedures; summary only). */
  buffer: CompositorBuffer;
}
