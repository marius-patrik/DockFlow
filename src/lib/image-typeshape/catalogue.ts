/**
 * Image slice 33 (§48): type & shape verification catalogue
 * as data. Pure; shared by panel, server probes and unit tests.
 */

export type TypeShapeStatus = 'handled' | 'partial';
export interface TypeShapeCase {
  id: string;
  group: string;
  title: string;
  detail: string;
  status: TypeShapeStatus;
  procedure: string;
}

const probe = 'image.typeShapeProbe';
export const TYPE_SHAPE_CASES: TypeShapeCase[] = [
  {
    id: 'point-paragraph',
    group: 'Type',
    title: 'Point vs paragraph type, wrap + overflow',
    detail:
      'Greedy wrap from measured word widths; box height splits visible lines from overflow text.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'character-metrics',
    group: 'Type',
    title: 'Tracking, leading, baseline, caps, scale',
    detail:
      'Character panel maths: tracking advance, leading px, baseline shift, all/small/title caps, H/V scale.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'paragraph-layout',
    group: 'Type',
    title: 'Alignment, indents, justify spacing',
    detail:
      'Left/centre/right/justify anchors, first-line and side indents, space before/after, justify distribution.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'hyphenation',
    group: 'Type',
    title: 'Hyphenation + justification limits',
    detail:
      'Vowel-group split points with min-prefix/suffix; word/letter/glyph scaling clamped to dialog limits. No language dictionary.',
    status: 'partial',
    procedure: probe,
  },
  {
    id: 'type-on-path',
    group: 'Type',
    title: 'Type on a path',
    detail:
      'Arc-length glyph placement along a polyline, flip side, start/end offsets, baseline shift along the normal.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'warp-text',
    group: 'Type',
    title: 'Warp Text styles with bend + distortion',
    detail:
      'Arc/arch/bulge/flag/wave/fish/rise/squeeze/twist displacement fields; bend 0 identity. Named shapes, not Adobe geometry.',
    status: 'partial',
    procedure: probe,
  },
  {
    id: 'shape-geometry',
    group: 'Shapes',
    title: 'Live shape outlines',
    detail:
      'Rect, rounded rect per-corner radii, ellipse, polygon, star inner ratio, line arrowheads width/length/concavity.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'live-shape-properties',
    group: 'Shapes',
    title: 'Live resize, radius linking, pixel snap',
    detail:
      'Resize keeps/clamps corner radii (linked or per-corner), pixel snapping and align-edges rounding.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'fill-stroke',
    group: 'Shapes',
    title: 'Fill/stroke dash + align',
    detail:
      'Dash segmentation with offset over path length; stroke align inside/centre/outside offsets.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'path-operations',
    group: 'Shapes',
    title: 'Path operations combine/subtract/intersect/exclude',
    detail:
      'Boolean coverage counts exact on a grid; no vector boolean kernel emitting new path data.',
    status: 'partial',
    procedure: probe,
  },
  {
    id: 'frame-fit',
    group: 'Shapes',
    title: 'Frame tool fit cover/contain/fill',
    detail:
      'Placed image rect + crop for cover/contain/fill with scale and offset inside the frame.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'copy-svg-css',
    group: 'Shapes',
    title: 'Copy shape as SVG / CSS, live preview',
    detail:
      'Shape serialises to standalone SVG and CSS; server renders shape + warped text preview over the document.',
    status: 'handled',
    procedure: 'image.typeShapePreview',
  },
];

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function searchTypeShapeCases(query: string): TypeShapeCase[] {
  const needle = fold(query.trim());
  if (!needle) return TYPE_SHAPE_CASES;
  return TYPE_SHAPE_CASES.filter((entry) =>
    fold(`${entry.id} ${entry.group} ${entry.title} ${entry.detail}`).includes(needle),
  );
}

export function typeShapeSummary() {
  return {
    total: TYPE_SHAPE_CASES.length,
    handled: TYPE_SHAPE_CASES.filter((entry) => entry.status === 'handled').length,
    partial: TYPE_SHAPE_CASES.filter((entry) => entry.status === 'partial').length,
    groups: [...new Set(TYPE_SHAPE_CASES.map((entry) => entry.group))],
  };
}
