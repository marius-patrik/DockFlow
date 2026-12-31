/**
 * Image slice 32 (§47): transform & warp verification catalogue
 * as data. Pure; shared by panel, server probes and unit tests.
 */

export type TransformStatus = 'handled' | 'partial';
export interface TransformCase {
  id: string;
  group: string;
  title: string;
  detail: string;
  status: TransformStatus;
  procedure: string;
}

const probe = 'image.transformProbe';
export const TRANSFORM_CASES: TransformCase[] = [
  {
    id: 'affine-compose',
    group: 'Free Transform',
    title: 'Affine compose / invert / apply',
    detail:
      '2×3 matrices compose associatively, invert round-trips points, singular matrices refused.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'reference-point',
    group: 'Free Transform',
    title: 'Reference point anchors',
    detail: '9-point anchor + custom point: scale/rotate/skew about the anchor leave it fixed.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'numeric-fields',
    group: 'Free Transform',
    title: 'Numeric W/H % angle skew readout',
    detail: 'Composed matrix decomposes back to width/height percent, rotation and skew fields.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'resampling',
    group: 'Resampling',
    title: 'Nearest / bilinear / bicubic kernels',
    detail:
      'Inverse-mapping resample; bicubic is Catmull-Rom. Preserve Details approximated by bicubic.',
    status: 'partial',
    procedure: probe,
  },
  {
    id: 'flip-rotate-canvas',
    group: 'Free Transform',
    title: 'Flip and 90° rotations lossless',
    detail:
      'Flip horizontal/vertical and quarter turns permute pixels exactly, no resampling loss.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'perspective-quad',
    group: 'Perspective',
    title: 'Perspective / distort quad',
    detail: 'Homography from four corner pairs, inverse-mapped; corners land on targets.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'warp-presets',
    group: 'Warp',
    title: 'Warp presets with bend %',
    detail:
      'Arc/arch/bulge/flag/wave/fish/inflate/squeeze/twist/cylinder displacement fields; bend 0 is identity.',
    status: 'partial',
    procedure: probe,
  },
  {
    id: 'puppet-pins',
    group: 'Warp',
    title: 'Puppet warp pins',
    detail:
      'Dragged pin moves its neighbourhood with inverse-distance falloff; fixed pins stay put. IDW mesh, not ARAP.',
    status: 'partial',
    procedure: probe,
  },
  {
    id: 'content-aware-scale',
    group: 'Scale',
    title: 'Content-aware scale seams',
    detail:
      'Gradient-energy seam carving remove/insert; protected mask raises energy so seams avoid it.',
    status: 'partial',
    procedure: probe,
  },
  {
    id: 'repeat-transform',
    group: 'Free Transform',
    title: 'Repeat / step-and-repeat',
    detail:
      'Transform again reapplies the matrix; step-and-repeat accumulates offset copies with bounds.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'bounds-crop-reveal',
    group: 'Canvas',
    title: 'Transformed bounds',
    detail: 'Corner-transformed bounding box for crop-to-content and reveal-all sizing.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'live-warp-preview',
    group: 'Warp',
    title: 'Live document warp preview',
    detail: 'Warp the real composite server-side with preset + bend, coverage delta reported.',
    status: 'handled',
    procedure: 'image.warpPreview',
  },
];

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function searchTransformCases(query: string): TransformCase[] {
  const needle = fold(query.trim());
  if (!needle) return TRANSFORM_CASES;
  return TRANSFORM_CASES.filter((entry) =>
    fold(`${entry.id} ${entry.group} ${entry.title} ${entry.detail}`).includes(needle),
  );
}

export function transformSummary() {
  return {
    total: TRANSFORM_CASES.length,
    handled: TRANSFORM_CASES.filter((entry) => entry.status === 'handled').length,
    partial: TRANSFORM_CASES.filter((entry) => entry.status === 'partial').length,
    groups: [...new Set(TRANSFORM_CASES.map((entry) => entry.group))],
  };
}
