export type SculptFilterType =
  | 'smooth'
  | 'inflate'
  | 'scale'
  | 'random'
  | 'relax'
  | 'surfaceSmooth'
  | 'sharpen'
  | 'enhanceDetails'
  | 'eraseDisplacement'
  | 'cloth';

export const SCULPT_FILTERS: SculptFilterType[] = [
  'smooth',
  'inflate',
  'scale',
  'random',
  'relax',
  'surfaceSmooth',
  'sharpen',
  'enhanceDetails',
  'eraseDisplacement',
  'cloth',
];

export type SculptMaskOperator =
  'invert' | 'clear' | 'blur' | 'sharpen' | 'expand' | 'contract' | 'fill';

export type SculptFaceSetOperator =
  'byNormals' | 'randomColors' | 'clear' | 'expand' | 'shrink' | 'bySharpEdges' | 'boundarySmooth';
