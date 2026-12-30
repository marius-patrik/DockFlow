export const ANIMATION_CATALOGUE = {
  keyframeTypes: ['keyframe', 'breakdown', 'extreme', 'jitter', 'movingHold'],
  interpolations: ['constant', 'linear', 'bezier'],
  easings: [
    'auto',
    'sine',
    'quad',
    'cubic',
    'quart',
    'quint',
    'expo',
    'circ',
    'back',
    'bounce',
    'elastic',
  ],
  handleTypes: ['free', 'aligned', 'vector', 'auto', 'autoClamped'],
  modifiers: ['generator', 'builtIn', 'cycles', 'noise', 'limits', 'stepped'],
  driverTypes: ['scripted', 'averaged', 'sum', 'min', 'max'],
  nlaBlends: ['replace', 'combine', 'add', 'subtract', 'multiply'],
  keyingSets: [
    'location',
    'rotation',
    'scaling',
    'locRot',
    'locRotScale',
    'wholeCharacter',
    'selectedBones',
  ],
} as const;

export const BUILTIN_KEYING_SETS: Record<string, string[]> = {
  location: ['transform.position'],
  rotation: ['transform.rotation'],
  scaling: ['transform.scale'],
  locRot: ['transform.position', 'transform.rotation'],
  locRotScale: ['transform.position', 'transform.rotation', 'transform.scale'],
  wholeCharacter: ['transform.position', 'transform.rotation', 'transform.scale'],
  selectedBones: ['pose'],
};

export interface AnimationEvaluation {
  frame: number;
  remappedFrame: number;
  values: Record<string, number>;
  markers: string[];
  previousKeyframe: number | null;
  nextKeyframe: number | null;
  warnings: string[];
}
