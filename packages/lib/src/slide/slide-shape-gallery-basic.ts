import { omitUndefined } from '@dockflow/lib/omit-undefined';
import type { SlideShape } from '@dockflow/lib/slide/slide-model';

/** Shape gallery, part 1: lines, rectangles, basic shapes and
 * block arrows (see slide-drawing.ts for the combined gallery). */

export type ShapeCategory =
  | 'lines'
  | 'rectangles'
  | 'basic'
  | 'block-arrows'
  | 'equation'
  | 'flowchart'
  | 'stars-banners'
  | 'callouts';

export const SHAPE_CATEGORIES: Array<{ id: ShapeCategory; label: string }> = [
  { id: 'lines', label: 'Lines' },
  { id: 'rectangles', label: 'Rectangles' },
  { id: 'basic', label: 'Basic Shapes' },
  { id: 'block-arrows', label: 'Block Arrows' },
  { id: 'equation', label: 'Equation Shapes' },
  { id: 'flowchart', label: 'Flowchart' },
  { id: 'stars-banners', label: 'Stars and Banners' },
  { id: 'callouts', label: 'Callouts' },
];

export interface GalleryShape {
  /** OOXML preset geometry name (`a:prstGeom prst`). */
  preset: string;
  label: string;
  category: ShapeCategory;
  kind: SlideShape['kind'];
  /** CSS clip-path approximating the geometry on canvas. */
  clip?: string;
}

export function polygon(points: Array<[number, number]>): string {
  return `polygon(${points.map(([x, y]) => `${x}% ${y}%`).join(', ')})`;
}

function regularPolygon(sides: number, rotate = -90): string {
  const points: Array<[number, number]> = [];
  for (let i = 0; i < sides; i++) {
    const angle = ((rotate + (360 / sides) * i) * Math.PI) / 180;
    points.push([
      Math.round((50 + 50 * Math.cos(angle)) * 10) / 10,
      Math.round((50 + 50 * Math.sin(angle)) * 10) / 10,
    ]);
  }
  return polygon(points);
}

export function star(points: number, inner = 0.45): string {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < points * 2; i++) {
    const radius = i % 2 === 0 ? 50 : 50 * inner;
    const angle = ((-90 + (180 / points) * i) * Math.PI) / 180;
    pts.push([
      Math.round((50 + radius * Math.cos(angle)) * 10) / 10,
      Math.round((50 + radius * Math.sin(angle)) * 10) / 10,
    ]);
  }
  return polygon(pts);
}

const ARROW_RIGHT = polygon([
  [0, 25],
  [62, 25],
  [62, 0],
  [100, 50],
  [62, 100],
  [62, 75],
  [0, 75],
]);
const ARROW_LEFT = polygon([
  [100, 25],
  [38, 25],
  [38, 0],
  [0, 50],
  [38, 100],
  [38, 75],
  [100, 75],
]);
const ARROW_UP = polygon([
  [25, 100],
  [25, 38],
  [0, 38],
  [50, 0],
  [100, 38],
  [75, 38],
  [75, 100],
]);
const ARROW_DOWN = polygon([
  [25, 0],
  [25, 62],
  [0, 62],
  [50, 100],
  [100, 62],
  [75, 62],
  [75, 0],
]);

export function g(
  preset: string,
  label: string,
  category: ShapeCategory,
  clip?: string,
  kind: SlideShape['kind'] = 'rect',
): GalleryShape {
  return omitUndefined({ preset, label, category, kind, clip });
}

export const SHAPE_GALLERY_BASIC: GalleryShape[] = [
  // Lines
  g('line', 'Line', 'lines', undefined, 'line'),
  g('straightConnector1', 'Line Arrow', 'lines', undefined, 'line'),
  g(
    'bentConnector3',
    'Elbow Connector',
    'lines',
    polygon([
      [0, 0],
      [55, 0],
      [55, 45],
      [100, 45],
      [100, 100],
      [45, 100],
      [45, 55],
      [0, 55],
    ]),
  ),
  g(
    'curvedConnector3',
    'Curved Connector',
    'lines',
    polygon([
      [0, 100],
      [0, 40],
      [40, 0],
      [100, 0],
      [100, 60],
      [60, 100],
    ]),
  ),
  g(
    'arc',
    'Arc',
    'lines',
    polygon([
      [50, 0],
      [100, 50],
      [85, 50],
      [50, 15],
      [15, 50],
      [0, 50],
    ]),
  ),
  // Rectangles
  g('rect', 'Rectangle', 'rectangles'),
  g('roundRect', 'Rounded Rectangle', 'rectangles'),
  g(
    'snip1Rect',
    'Snip Single Corner Rectangle',
    'rectangles',
    polygon([
      [0, 0],
      [82, 0],
      [100, 18],
      [100, 100],
      [0, 100],
    ]),
  ),
  g(
    'snip2SameRect',
    'Snip Same Side Corner Rectangle',
    'rectangles',
    polygon([
      [18, 0],
      [82, 0],
      [100, 18],
      [100, 100],
      [0, 100],
      [0, 18],
    ]),
  ),
  g(
    'snip2DiagRect',
    'Snip Diagonal Corner Rectangle',
    'rectangles',
    polygon([
      [18, 0],
      [100, 0],
      [100, 82],
      [82, 100],
      [0, 100],
      [0, 18],
    ]),
  ),
  g(
    'snipRoundRect',
    'Snip and Round Single Corner Rectangle',
    'rectangles',
    polygon([
      [0, 0],
      [82, 0],
      [100, 18],
      [100, 100],
      [0, 100],
    ]),
  ),
  g('round1Rect', 'Round Single Corner Rectangle', 'rectangles'),
  g('round2SameRect', 'Round Same Side Corner Rectangle', 'rectangles'),
  g('round2DiagRect', 'Round Diagonal Corner Rectangle', 'rectangles'),
  // Basic shapes
  g('ellipse', 'Oval', 'basic', undefined, 'ellipse'),
  g(
    'triangle',
    'Isosceles Triangle',
    'basic',
    polygon([
      [50, 0],
      [100, 100],
      [0, 100],
    ]),
    'triangle',
  ),
  g(
    'rtTriangle',
    'Right Triangle',
    'basic',
    polygon([
      [0, 0],
      [100, 100],
      [0, 100],
    ]),
  ),
  g(
    'parallelogram',
    'Parallelogram',
    'basic',
    polygon([
      [25, 0],
      [100, 0],
      [75, 100],
      [0, 100],
    ]),
  ),
  g(
    'trapezoid',
    'Trapezoid',
    'basic',
    polygon([
      [20, 0],
      [80, 0],
      [100, 100],
      [0, 100],
    ]),
  ),
  g(
    'diamond',
    'Diamond',
    'basic',
    polygon([
      [50, 0],
      [100, 50],
      [50, 100],
      [0, 50],
    ]),
    'diamond',
  ),
  g('pentagon', 'Regular Pentagon', 'basic', regularPolygon(5)),
  g('hexagon', 'Hexagon', 'basic', regularPolygon(6, 0)),
  g('heptagon', 'Heptagon', 'basic', regularPolygon(7)),
  g('octagon', 'Octagon', 'basic', regularPolygon(8, -67.5)),
  g('decagon', 'Decagon', 'basic', regularPolygon(10)),
  g('dodecagon', 'Dodecagon', 'basic', regularPolygon(12)),
  g(
    'pie',
    'Pie',
    'basic',
    polygon([
      [50, 50],
      [50, 0],
      [100, 0],
      [100, 100],
      [0, 100],
      [0, 50],
    ]),
  ),
  g(
    'chord',
    'Chord',
    'basic',
    polygon([
      [0, 50],
      [50, 0],
      [100, 50],
      [100, 100],
      [0, 100],
    ]),
  ),
  g(
    'teardrop',
    'Teardrop',
    'basic',
    polygon([
      [50, 0],
      [100, 50],
      [85, 90],
      [50, 100],
      [15, 90],
      [0, 50],
    ]),
  ),
  g(
    'frame',
    'Frame',
    'basic',
    polygon([
      [0, 0],
      [100, 0],
      [100, 100],
      [0, 100],
      [0, 18],
      [82, 18],
      [82, 82],
      [18, 82],
      [18, 18],
      [0, 18],
    ]),
  ),
  g(
    'halfFrame',
    'Half Frame',
    'basic',
    polygon([
      [0, 0],
      [100, 0],
      [100, 100],
      [82, 100],
      [82, 18],
      [18, 18],
      [18, 100],
      [0, 100],
    ]),
  ),
  g(
    'corner',
    'Corner',
    'basic',
    polygon([
      [0, 0],
      [45, 0],
      [45, 55],
      [100, 55],
      [100, 100],
      [0, 100],
    ]),
  ),
  g(
    'diagStripe',
    'Diagonal Stripe',
    'basic',
    polygon([
      [55, 0],
      [100, 0],
      [45, 100],
      [0, 100],
    ]),
  ),
  g(
    'plus',
    'Cross',
    'basic',
    polygon([
      [35, 0],
      [65, 0],
      [65, 35],
      [100, 35],
      [100, 65],
      [65, 65],
      [65, 100],
      [35, 100],
      [35, 65],
      [0, 65],
      [0, 35],
      [35, 35],
    ]),
  ),
  g(
    'plaque',
    'Plaque',
    'basic',
    polygon([
      [12, 0],
      [88, 0],
      [100, 12],
      [100, 88],
      [88, 100],
      [12, 100],
      [0, 88],
      [0, 12],
    ]),
  ),
  g('can', 'Can', 'basic'),
  g(
    'cube',
    'Cube',
    'basic',
    polygon([
      [25, 0],
      [100, 0],
      [100, 75],
      [75, 100],
      [0, 100],
      [0, 25],
    ]),
  ),
  g(
    'bevel',
    'Bevel',
    'basic',
    polygon([
      [15, 15],
      [85, 15],
      [100, 0],
      [100, 100],
      [0, 100],
      [0, 0],
    ]),
  ),
  g('donut', 'Donut', 'basic'),
  g('noSmoking', 'No Symbol', 'basic'),
  g(
    'blockArc',
    'Block Arc',
    'basic',
    polygon([
      [50, 0],
      [100, 50],
      [70, 50],
      [50, 30],
      [30, 50],
      [0, 50],
    ]),
  ),
  g(
    'foldedCorner',
    'Folded Corner',
    'basic',
    polygon([
      [0, 0],
      [75, 0],
      [100, 25],
      [100, 100],
      [0, 100],
    ]),
  ),
  g('smileyFace', 'Smiley Face', 'basic', undefined, 'ellipse'),
  g(
    'heart',
    'Heart',
    'basic',
    polygon([
      [50, 100],
      [0, 55],
      [0, 25],
      [25, 0],
      [50, 18],
      [75, 0],
      [100, 25],
      [100, 55],
    ]),
  ),
  g(
    'lightningBolt',
    'Lightning Bolt',
    'basic',
    polygon([
      [55, 0],
      [100, 0],
      [60, 45],
      [90, 45],
      [35, 100],
      [45, 55],
      [15, 55],
    ]),
  ),
  g('sun', 'Sun', 'basic', star(12, 0.72)),
  g(
    'moon',
    'Moon',
    'basic',
    polygon([
      [75, 0],
      [40, 25],
      [40, 75],
      [75, 100],
      [25, 85],
      [0, 50],
      [25, 15],
    ]),
  ),
  g('cloud', 'Cloud', 'basic'),
  // Block arrows
  g('rightArrow', 'Right Arrow', 'block-arrows', ARROW_RIGHT, 'arrow'),
  g('leftArrow', 'Left Arrow', 'block-arrows', ARROW_LEFT),
  g('upArrow', 'Up Arrow', 'block-arrows', ARROW_UP),
  g('downArrow', 'Down Arrow', 'block-arrows', ARROW_DOWN),
  g(
    'leftRightArrow',
    'Left-Right Arrow',
    'block-arrows',
    polygon([
      [0, 50],
      [22, 15],
      [22, 35],
      [78, 35],
      [78, 15],
      [100, 50],
      [78, 85],
      [78, 65],
      [22, 65],
      [22, 85],
    ]),
  ),
  g(
    'upDownArrow',
    'Up-Down Arrow',
    'block-arrows',
    polygon([
      [50, 0],
      [85, 22],
      [65, 22],
      [65, 78],
      [85, 78],
      [50, 100],
      [15, 78],
      [35, 78],
      [35, 22],
      [15, 22],
    ]),
  ),
  g('quadArrow', 'Quad Arrow', 'block-arrows', star(4, 0.38)),
  g(
    'bentArrow',
    'Bent Arrow',
    'block-arrows',
    polygon([
      [0, 0],
      [55, 0],
      [55, 35],
      [75, 35],
      [75, 15],
      [100, 50],
      [75, 85],
      [75, 65],
      [35, 65],
      [35, 100],
      [0, 100],
    ]),
  ),
  g(
    'uTurnArrow',
    'U-Turn Arrow',
    'block-arrows',
    polygon([
      [25, 100],
      [25, 30],
      [50, 0],
      [75, 30],
      [75, 55],
      [90, 55],
      [65, 85],
      [40, 55],
      [55, 55],
      [55, 100],
    ]),
  ),
  g(
    'circularArrow',
    'Circular Arrow',
    'block-arrows',
    polygon([
      [50, 0],
      [100, 25],
      [80, 25],
      [80, 60],
      [50, 85],
      [15, 60],
      [35, 40],
      [50, 55],
      [65, 40],
      [65, 25],
      [40, 25],
    ]),
  ),
  g('stripedRightArrow', 'Striped Right Arrow', 'block-arrows', ARROW_RIGHT),
  g(
    'notchedRightArrow',
    'Notched Right Arrow',
    'block-arrows',
    polygon([
      [0, 25],
      [62, 25],
      [62, 0],
      [100, 50],
      [62, 100],
      [62, 75],
      [0, 75],
      [18, 50],
    ]),
  ),
  g(
    'homePlate',
    'Pentagon Arrow',
    'block-arrows',
    polygon([
      [0, 0],
      [65, 0],
      [100, 50],
      [65, 100],
      [0, 100],
    ]),
  ),
  g(
    'chevron',
    'Chevron',
    'block-arrows',
    polygon([
      [0, 0],
      [65, 0],
      [100, 50],
      [65, 100],
      [0, 100],
      [35, 50],
    ]),
  ),
  g('rightArrowCallout', 'Right Arrow Callout', 'block-arrows', ARROW_RIGHT),
  g(
    'leftRightUpArrow',
    'Left-Right-Up Arrow',
    'block-arrows',
    polygon([
      [50, 0],
      [75, 25],
      [60, 25],
      [60, 40],
      [85, 40],
      [85, 25],
      [100, 50],
      [85, 75],
      [85, 60],
      [15, 60],
      [15, 75],
      [0, 50],
      [15, 25],
      [15, 40],
      [40, 40],
      [40, 25],
      [25, 25],
    ]),
  ),
];
