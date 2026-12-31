import type { BlenderStripType } from './scene-types';

export const SEQUENCER_CATALOGUE = {
  stripTypes: [
    'movie',
    'image',
    'imageSequence',
    'sound',
    'scene',
    'mask',
    'meta',
    'adjustment',
    'text',
    'colour',
    'effect',
  ],
  effectTypes: [
    'crossfade',
    'gammaCross',
    'wipe',
    'glow',
    'transform',
    'speedControl',
    'multicam',
    'gaussianBlur',
    'colour',
    'adjustment',
  ],
  blendModes: ['replace', 'alphaOver', 'alphaUnder', 'add', 'subtract', 'multiply', 'screen'],
  modifierTypes: [
    'colourBalance',
    'curves',
    'hueCorrect',
    'brightContrast',
    'mask',
    'whiteBalance',
    'tonemap',
    'sequencerTonemap',
  ],
  scopes: ['histogram', 'waveform', 'vectorscope', 'luma'],
  operators: [
    'updateSettings',
    'addStrip',
    'removeStrip',
    'duplicateStrip',
    'splitStrip',
    'slipStrip',
    'slideStrip',
    'moveStrip',
    'renameStrip',
    'toggleLock',
    'toggleMute',
    'selectStrip',
    'setSpeed',
    'toggleReverse',
    'freezeFrame',
    'addRetimingKey',
    'addTransition',
    'addEffect',
    'addModifier',
    'removeModifier',
    'groupMeta',
    'ungroupMeta',
    'addMarker',
    'removeMarker',
    'setPreviewRange',
    'setCurrentFrame',
    'multicamSelect',
    'copyStrip',
    'pasteStrip',
    'updateStrip',
  ],
} as const;

export type SequencerOperator = (typeof SEQUENCER_CATALOGUE.operators)[number];

export const STRIP_COLOURS: Record<BlenderStripType, [number, number, number, number]> = {
  movie: [0.25, 0.45, 0.85, 1],
  image: [0.3, 0.7, 0.45, 1],
  imageSequence: [0.35, 0.75, 0.5, 1],
  sound: [0.2, 0.75, 0.75, 1],
  scene: [0.85, 0.55, 0.25, 1],
  mask: [0.6, 0.6, 0.65, 1],
  meta: [0.5, 0.4, 0.8, 1],
  adjustment: [0.9, 0.8, 0.3, 1],
  text: [0.95, 0.95, 0.95, 1],
  colour: [0.15, 0.15, 0.2, 1],
  effect: [0.85, 0.35, 0.55, 1],
};

export interface SequencerEvaluation {
  frame: number;
  activeStrips: {
    id: string;
    name: string;
    type: BlenderStripType;
    channel: number;
    sourceFrame: number;
    alpha: number;
    color: [number, number, number, number];
  }[];
  meanColor: [number, number, number, number];
  audio: { stripId: string; name: string; volume: number; pan: number; pitch: number }[];
  mixVolume: number;
  texts: { stripId: string; body: string }[];
  scopes: {
    histogram: number[];
    luma: number;
    waveformMin: number;
    waveformMax: number;
    vectorscope: [number, number];
  };
  warnings: string[];
}
export { defaultStrip } from './default-strip';
export { evaluateSequencer } from './evaluate-sequencer';
export { normalizeSequencer } from './normalize-sequencer';
export { sequencerPlan } from './sequencer-plan';
export { snapFrame } from './snap-frame';
export { sourceFrameAt } from './source-frame-at';
export { stripEnd } from './strip-end';
