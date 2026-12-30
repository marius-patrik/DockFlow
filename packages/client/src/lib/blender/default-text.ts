import type { BlenderText } from './scene-types';

export function defaultText(body = 'Text'): BlenderText {
  return {
    body,
    fontFamily: 'Noto Sans',
    bold: false,
    italic: false,
    size: 1,
    alignX: 'left',
    alignY: 'topBaseline',
    characterSpacing: 1,
    wordSpacing: 1,
    lineSpacing: 1,
    shear: 0,
    extrudeDepth: 0,
    bevelDepth: 0,
    bevelResolution: 1,
    offset: 0,
    resolution: 6,
    fillMode: 'both',
    textBoxWidth: 0,
    followCurveId: null,
  };
}
