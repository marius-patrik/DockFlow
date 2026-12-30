import type {
  BlenderGreasePencil,
  BlenderGreasePencilLayer,
  BlenderGreasePencilPreset,
  BlenderGreasePencilStroke,
  BlenderSceneDocument,
} from '../scene-types';
import { circlePositions } from './circle-positions';
import { defaultGreasePencilMaterial } from './default-grease-pencil-material';
import { lineArtStrokes } from './line-art-strokes';
import { strokeFrom } from './stroke-from';
import { uid } from './uid';

export function createGreasePencil(
  preset: BlenderGreasePencilPreset,
  document?: BlenderSceneDocument,
  name?: string,
): BlenderGreasePencil {
  const material = defaultGreasePencilMaterial();
  const strokes: BlenderGreasePencilStroke[] = [];
  if (preset === 'stroke') {
    strokes.push(
      strokeFrom(material.id, [
        [-1, 0, 0],
        [-0.3, 0.6, 0],
        [0.4, -0.4, 0],
        [1, 0.3, 0],
      ]),
    );
  } else if (preset === 'monkey') {
    strokes.push(strokeFrom(material.id, circlePositions([0, 0, 0], 1), { cyclic: true }));
    strokes.push(
      strokeFrom(material.id, circlePositions([-1.05, 0.25, 0], 0.32), { cyclic: true }),
    );
    strokes.push(strokeFrom(material.id, circlePositions([1.05, 0.25, 0], 0.32), { cyclic: true }));
    strokes.push(
      strokeFrom(material.id, circlePositions([-0.35, 0.25, 0], 0.14), {
        cyclic: true,
        fill: true,
      }),
    );
    strokes.push(
      strokeFrom(material.id, circlePositions([0.35, 0.25, 0], 0.14), { cyclic: true, fill: true }),
    );
    strokes.push(
      strokeFrom(material.id, [
        [-0.45, -0.45, 0],
        [0, -0.65, 0],
        [0.45, -0.45, 0],
      ]),
    );
  } else if (preset === 'lineArt' && document) {
    strokes.push(...lineArtStrokes(document, material.id));
  }
  const layer: BlenderGreasePencilLayer = {
    id: uid('gp-layer'),
    name: 'Lines',
    hide: false,
    lock: false,
    opacity: 1,
    blendMode: 'regular',
    maskLayerIds: [],
    invertMask: false,
    parentBone: '',
    useInViewLayer: true,
    onionSkinning: true,
    keyframes: [
      { frame: 1, type: 'keyframe', blank: strokes.length === 0, selected: true, strokes },
    ],
  };
  return {
    id: uid('grease-pencil'),
    name: name || (preset === 'monkey' ? 'Monkey' : 'Grease Pencil'),
    activeLayerId: layer.id,
    activeMaterialId: material.id,
    drawSettings: {
      placement: 'view',
      depthOrder: '3d',
      alignToView: false,
      addCaps: true,
      autoMerge: false,
      pinMaterial: false,
      interpolate: false,
    },
    onionSkinning: {
      enabled: false,
      before: 1,
      after: 1,
      opacity: 0.5,
      beforeColor: [0.2, 0.8, 0.2],
      afterColor: [0.8, 0.2, 0.2],
      ghostTypes: ['keyframe', 'breakdown', 'extreme'],
    },
    layers: [layer],
    materials: [material],
    modifiers: [],
    effects: [],
  };
}
