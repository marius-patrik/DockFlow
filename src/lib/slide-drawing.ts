import {
  makeSlideShape,
  newSlideId,
  type SlideDeck,
  type SlideShape,
  type SlideTheme,
} from './slide-model';
import type { AlignMode } from './slide-operations';

/** Drawing (slice 8, §2.5 Home): shape gallery, quick styles, fill /
 * outline / effects projection, align / distribute / rotate / group.
 * Pure and shared by the panel, server procedures and smoke tests. */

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

function polygon(points: Array<[number, number]>): string {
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

function star(points: number, inner = 0.45): string {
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

function g(
  preset: string,
  label: string,
  category: ShapeCategory,
  clip?: string,
  kind: SlideShape['kind'] = 'rect',
): GalleryShape {
  return { preset, label, category, kind, clip };
}

export const SHAPE_GALLERY: GalleryShape[] = [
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
  // Equation
  g(
    'mathPlus',
    'Plus',
    'equation',
    polygon([
      [38, 0],
      [62, 0],
      [62, 38],
      [100, 38],
      [100, 62],
      [62, 62],
      [62, 100],
      [38, 100],
      [38, 62],
      [0, 62],
      [0, 38],
      [38, 38],
    ]),
  ),
  g(
    'mathMinus',
    'Minus',
    'equation',
    polygon([
      [0, 38],
      [100, 38],
      [100, 62],
      [0, 62],
    ]),
  ),
  g('mathMultiply', 'Multiply', 'equation', star(4, 0.3)),
  g('mathDivide', 'Divide', 'equation'),
  g(
    'mathEqual',
    'Equal',
    'equation',
    polygon([
      [0, 25],
      [100, 25],
      [100, 42],
      [0, 42],
      [0, 58],
      [100, 58],
      [100, 75],
      [0, 75],
    ]),
  ),
  g(
    'mathNotEqual',
    'Not Equal',
    'equation',
    polygon([
      [0, 25],
      [100, 25],
      [100, 42],
      [0, 42],
      [0, 58],
      [100, 58],
      [100, 75],
      [0, 75],
    ]),
  ),
  // Flowchart
  g('flowChartProcess', 'Process', 'flowchart'),
  g('flowChartAlternateProcess', 'Alternate Process', 'flowchart'),
  g(
    'flowChartDecision',
    'Decision',
    'flowchart',
    polygon([
      [50, 0],
      [100, 50],
      [50, 100],
      [0, 50],
    ]),
  ),
  g(
    'flowChartInputOutput',
    'Data',
    'flowchart',
    polygon([
      [25, 0],
      [100, 0],
      [75, 100],
      [0, 100],
    ]),
  ),
  g('flowChartPredefinedProcess', 'Predefined Process', 'flowchart'),
  g('flowChartInternalStorage', 'Internal Storage', 'flowchart'),
  g(
    'flowChartDocument',
    'Document',
    'flowchart',
    polygon([
      [0, 0],
      [100, 0],
      [100, 82],
      [75, 100],
      [50, 84],
      [25, 100],
      [0, 84],
    ]),
  ),
  g(
    'flowChartMultidocument',
    'Multidocument',
    'flowchart',
    polygon([
      [8, 8],
      [100, 8],
      [100, 90],
      [75, 100],
      [50, 88],
      [25, 100],
      [8, 90],
    ]),
  ),
  g('flowChartTerminator', 'Terminator', 'flowchart'),
  g(
    'flowChartPreparation',
    'Preparation',
    'flowchart',
    polygon([
      [25, 0],
      [75, 0],
      [100, 50],
      [75, 100],
      [25, 100],
      [0, 50],
    ]),
  ),
  g(
    'flowChartManualInput',
    'Manual Input',
    'flowchart',
    polygon([
      [0, 22],
      [100, 0],
      [100, 100],
      [0, 100],
    ]),
  ),
  g(
    'flowChartManualOperation',
    'Manual Operation',
    'flowchart',
    polygon([
      [0, 0],
      [100, 0],
      [80, 100],
      [20, 100],
    ]),
  ),
  g('flowChartConnector', 'Connector', 'flowchart', undefined, 'ellipse'),
  g(
    'flowChartOffpageConnector',
    'Off-page Connector',
    'flowchart',
    polygon([
      [0, 0],
      [100, 0],
      [100, 65],
      [50, 100],
      [0, 65],
    ]),
  ),
  g(
    'flowChartPunchedCard',
    'Card',
    'flowchart',
    polygon([
      [22, 0],
      [100, 0],
      [100, 100],
      [0, 100],
      [0, 22],
    ]),
  ),
  g(
    'flowChartPunchedTape',
    'Punched Tape',
    'flowchart',
    polygon([
      [0, 12],
      [25, 0],
      [50, 12],
      [75, 0],
      [100, 12],
      [100, 88],
      [75, 100],
      [50, 88],
      [25, 100],
      [0, 88],
    ]),
  ),
  g('flowChartSummingJunction', 'Summing Junction', 'flowchart', undefined, 'ellipse'),
  g('flowChartOr', 'Or', 'flowchart', undefined, 'ellipse'),
  g(
    'flowChartCollate',
    'Collate',
    'flowchart',
    polygon([
      [0, 0],
      [100, 0],
      [50, 50],
      [100, 100],
      [0, 100],
      [50, 50],
    ]),
  ),
  g(
    'flowChartSort',
    'Sort',
    'flowchart',
    polygon([
      [50, 0],
      [100, 50],
      [0, 50],
      [50, 100],
      [100, 50],
      [0, 50],
    ]),
  ),
  g(
    'flowChartExtract',
    'Extract',
    'flowchart',
    polygon([
      [50, 0],
      [100, 100],
      [0, 100],
    ]),
  ),
  g(
    'flowChartMerge',
    'Merge',
    'flowchart',
    polygon([
      [0, 0],
      [100, 0],
      [50, 100],
    ]),
  ),
  g(
    'flowChartOnlineStorage',
    'Stored Data',
    'flowchart',
    polygon([
      [18, 0],
      [100, 0],
      [82, 50],
      [100, 100],
      [18, 100],
      [0, 50],
    ]),
  ),
  g('flowChartMagneticTape', 'Sequential Access Storage', 'flowchart', undefined, 'ellipse'),
  g('flowChartMagneticDisk', 'Magnetic Disk', 'flowchart'),
  g('flowChartMagneticDrum', 'Direct Access Storage', 'flowchart'),
  g(
    'flowChartDisplay',
    'Display',
    'flowchart',
    polygon([
      [22, 0],
      [78, 0],
      [100, 50],
      [78, 100],
      [22, 100],
      [0, 50],
    ]),
  ),
  g(
    'flowChartDelay',
    'Delay',
    'flowchart',
    polygon([
      [0, 0],
      [60, 0],
      [100, 50],
      [60, 100],
      [0, 100],
    ]),
  ),
  // Stars and banners
  g('star4', '4-Point Star', 'stars-banners', star(4, 0.32)),
  g('star5', '5-Point Star', 'stars-banners', star(5), 'star'),
  g('star6', '6-Point Star', 'stars-banners', star(6, 0.58)),
  g('star7', '7-Point Star', 'stars-banners', star(7, 0.55)),
  g('star8', '8-Point Star', 'stars-banners', star(8, 0.6)),
  g('star12', '12-Point Star', 'stars-banners', star(12, 0.72)),
  g('star16', '16-Point Star', 'stars-banners', star(16, 0.78)),
  g('star24', '24-Point Star', 'stars-banners', star(24, 0.84)),
  g('star32', '32-Point Star', 'stars-banners', star(32, 0.88)),
  g('irregularSeal1', 'Explosion 1', 'stars-banners', star(11, 0.62)),
  g('irregularSeal2', 'Explosion 2', 'stars-banners', star(14, 0.55)),
  g(
    'ribbon',
    'Down Ribbon',
    'stars-banners',
    polygon([
      [0, 0],
      [100, 0],
      [100, 55],
      [82, 42],
      [82, 100],
      [50, 78],
      [18, 100],
      [18, 42],
      [0, 55],
    ]),
  ),
  g(
    'ribbon2',
    'Up Ribbon',
    'stars-banners',
    polygon([
      [18, 0],
      [50, 22],
      [82, 0],
      [82, 58],
      [100, 45],
      [100, 100],
      [0, 100],
      [0, 45],
      [18, 58],
    ]),
  ),
  g(
    'ellipseRibbon',
    'Curved Down Ribbon',
    'stars-banners',
    polygon([
      [0, 18],
      [50, 0],
      [100, 18],
      [100, 72],
      [82, 58],
      [82, 100],
      [50, 82],
      [18, 100],
      [18, 58],
      [0, 72],
    ]),
  ),
  g('verticalScroll', 'Vertical Scroll', 'stars-banners'),
  g('horizontalScroll', 'Horizontal Scroll', 'stars-banners'),
  g(
    'wave',
    'Wave',
    'stars-banners',
    polygon([
      [0, 22],
      [25, 0],
      [50, 22],
      [75, 0],
      [100, 22],
      [100, 78],
      [75, 100],
      [50, 78],
      [25, 100],
      [0, 78],
    ]),
  ),
  g(
    'doubleWave',
    'Double Wave',
    'stars-banners',
    polygon([
      [0, 18],
      [20, 0],
      [40, 18],
      [60, 0],
      [80, 18],
      [100, 0],
      [100, 82],
      [80, 100],
      [60, 82],
      [40, 100],
      [20, 82],
      [0, 100],
    ]),
  ),
  // Callouts
  g(
    'wedgeRectCallout',
    'Rectangular Callout',
    'callouts',
    polygon([
      [0, 0],
      [100, 0],
      [100, 72],
      [55, 72],
      [32, 100],
      [38, 72],
      [0, 72],
    ]),
  ),
  g(
    'wedgeRoundRectCallout',
    'Rounded Rectangular Callout',
    'callouts',
    polygon([
      [0, 0],
      [100, 0],
      [100, 72],
      [55, 72],
      [32, 100],
      [38, 72],
      [0, 72],
    ]),
  ),
  g('wedgeEllipseCallout', 'Oval Callout', 'callouts'),
  g('cloudCallout', 'Cloud Callout', 'callouts'),
  g(
    'borderCallout1',
    'Line Callout 1',
    'callouts',
    polygon([
      [0, 0],
      [100, 0],
      [100, 72],
      [45, 72],
      [20, 100],
      [30, 72],
      [0, 72],
    ]),
  ),
  g(
    'borderCallout2',
    'Line Callout 2',
    'callouts',
    polygon([
      [0, 0],
      [100, 0],
      [100, 72],
      [60, 72],
      [45, 88],
      [20, 100],
      [38, 72],
      [0, 72],
    ]),
  ),
  g(
    'borderCallout3',
    'Line Callout 3',
    'callouts',
    polygon([
      [0, 0],
      [100, 0],
      [100, 72],
      [65, 72],
      [55, 86],
      [35, 92],
      [20, 100],
      [42, 72],
      [0, 72],
    ]),
  ),
  g(
    'accentCallout1',
    'Accent Line Callout 1',
    'callouts',
    polygon([
      [0, 0],
      [100, 0],
      [100, 72],
      [45, 72],
      [20, 100],
      [30, 72],
      [0, 72],
    ]),
  ),
  g(
    'accentBorderCallout1',
    'Accent Border Callout 1',
    'callouts',
    polygon([
      [0, 0],
      [100, 0],
      [100, 72],
      [45, 72],
      [20, 100],
      [30, 72],
      [0, 72],
    ]),
  ),
];

export function galleryShape(preset: string): GalleryShape | undefined {
  return SHAPE_GALLERY.find((s) => s.preset === preset);
}

export function searchShapeGallery(query: string): GalleryShape[] {
  const needle = query
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  if (!needle) return SHAPE_GALLERY;
  const terms = needle.split(/\s+/);
  return SHAPE_GALLERY.filter((s) => {
    const haystack = `${s.label} ${s.preset} ${s.category}`
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}

/** Recently-used gallery presets, most recent first, capped. */
export function pushRecentShape(recent: string[], preset: string, cap = 8): string[] {
  return [preset, ...recent.filter((p) => p !== preset)].slice(0, cap);
}

export function makeGalleryShape(preset: string, theme: SlideTheme): SlideShape {
  const entry = galleryShape(preset);
  const isLine = entry?.kind === 'line';
  return makeSlideShape({
    kind: entry?.kind ?? 'rect',
    geometry: preset,
    name: entry?.label ?? preset,
    x: 4.5,
    y: 2.8,
    w: 2.5,
    h: isLine ? 0.05 : 1.6,
    fontSize: 18,
    color: '#ffffff',
    fontFamily: theme.bodyFont,
    fill: isLine ? 'transparent' : theme.accent,
    fillType: 'solid',
    gradientFrom: theme.accent,
    lineColor: isLine ? theme.accent : 'transparent',
    arrowEnd: preset === 'straightConnector1' ? 'arrow' : 'none',
    align: 'center',
    valign: 'middle',
  });
}

// --- Quick Styles -----------------------------------------------------------

export interface QuickStyle {
  id: string;
  label: string;
}

export const QUICK_STYLES: QuickStyle[] = [
  { id: 'accent-filled', label: 'Coloured Fill — Accent' },
  { id: 'accent-outline', label: 'Coloured Outline — Accent' },
  { id: 'accent-light', label: 'Light Fill, Accent Outline' },
  { id: 'dark-filled', label: 'Coloured Fill — Dark' },
  { id: 'gradient', label: 'Gradient Fill — Accent' },
  { id: 'gradient-dark', label: 'Gradient Fill — Dark' },
  { id: 'shadow', label: 'Fill with Shadow' },
  { id: 'glow', label: 'Fill with Glow' },
  { id: 'bevel', label: 'Bevelled Fill' },
  { id: 'reflection', label: 'Fill with Reflection' },
  { id: 'soft', label: 'Soft Edges' },
  { id: 'intense', label: 'Intense Effect — Accent' },
];

function shade(hex: string, factor: number): string {
  const match = hex.match(/^#([0-9a-f]{6})$/i);
  if (!match) return hex;
  const value = Number.parseInt(match[1], 16);
  const channel = (shift: number) =>
    Math.max(0, Math.min(255, Math.round(((value >> shift) & 0xff) * factor)));
  return `#${[channel(16), channel(8), channel(0)]
    .map((c) => c.toString(16).padStart(2, '0'))
    .join('')}`;
}

/** The shape patch a Quick Style applies, derived from the deck theme. */
export function quickStylePatch(styleId: string, theme: SlideTheme): Partial<SlideShape> {
  const base: Partial<SlideShape> = {
    quickStyle: styleId,
    effectPreset: '',
    shapeShadow: false,
    shapeReflection: false,
    shapeGlow: false,
    shapeSoftEdges: false,
    shapeBevel: false,
    shapeRotation3d: 0,
    shapeRotation3dY: 0,
    fillType: 'solid',
  };
  switch (styleId) {
    case 'accent-outline':
      return {
        ...base,
        fill: 'transparent',
        fillType: 'none',
        lineColor: theme.accent,
        lineWidth: 2.25,
        color: theme.text,
      };
    case 'accent-light':
      return {
        ...base,
        fill: shade(theme.accent, 2.6),
        lineColor: theme.accent,
        lineWidth: 1.5,
        color: theme.text,
      };
    case 'dark-filled':
      return {
        ...base,
        fill: shade(theme.accent, 0.45),
        lineColor: 'transparent',
        color: '#ffffff',
      };
    case 'gradient':
      return {
        ...base,
        fillType: 'gradient',
        gradientFrom: shade(theme.accent, 1.35),
        gradientTo: shade(theme.accent, 0.6),
        gradientAngle: 90,
        fill: theme.accent,
        lineColor: 'transparent',
        color: '#ffffff',
      };
    case 'gradient-dark':
      return {
        ...base,
        fillType: 'gradient',
        gradientFrom: shade(theme.accent, 0.8),
        gradientTo: shade(theme.accent, 0.25),
        gradientAngle: 45,
        fill: shade(theme.accent, 0.5),
        lineColor: 'transparent',
        color: '#ffffff',
      };
    case 'shadow':
      return {
        ...base,
        fill: theme.accent,
        lineColor: 'transparent',
        color: '#ffffff',
        shapeShadow: true,
        effectPreset: 'shadow',
      };
    case 'glow':
      return {
        ...base,
        fill: theme.accent,
        lineColor: 'transparent',
        color: '#ffffff',
        shapeGlow: true,
        effectPreset: 'glow',
      };
    case 'bevel':
      return {
        ...base,
        fill: theme.accent,
        lineColor: shade(theme.accent, 0.6),
        lineWidth: 1,
        color: '#ffffff',
        shapeBevel: true,
        effectPreset: 'bevel',
      };
    case 'reflection':
      return {
        ...base,
        fill: theme.accent,
        lineColor: 'transparent',
        color: '#ffffff',
        shapeReflection: true,
        effectPreset: 'reflection',
      };
    case 'soft':
      return {
        ...base,
        fill: theme.accent,
        lineColor: 'transparent',
        color: '#ffffff',
        shapeSoftEdges: true,
        effectPreset: 'soft-edges',
      };
    case 'intense':
      return {
        ...base,
        fillType: 'gradient',
        gradientFrom: shade(theme.accent, 1.2),
        gradientTo: shade(theme.accent, 0.5),
        fill: theme.accent,
        lineColor: shade(theme.accent, 0.5),
        lineWidth: 1.5,
        color: '#ffffff',
        shapeShadow: true,
        shapeBevel: true,
        effectPreset: 'intense',
      };
    default:
      return { ...base, fill: theme.accent, lineColor: 'transparent', color: '#ffffff' };
  }
}

export const EFFECT_PRESETS: Array<{ id: string; label: string; patch: Partial<SlideShape> }> = [
  {
    id: '',
    label: 'None',
    patch: {
      shapeShadow: false,
      shapeReflection: false,
      shapeGlow: false,
      shapeSoftEdges: false,
      shapeBevel: false,
      shapeRotation3d: 0,
      shapeRotation3dY: 0,
    },
  },
  { id: 'shadow', label: 'Shadow', patch: { shapeShadow: true } },
  { id: 'reflection', label: 'Reflection', patch: { shapeReflection: true } },
  { id: 'glow', label: 'Glow', patch: { shapeGlow: true } },
  { id: 'soft-edges', label: 'Soft Edges', patch: { shapeSoftEdges: true } },
  { id: 'bevel', label: 'Bevel', patch: { shapeBevel: true } },
  {
    id: 'perspective',
    label: '3-D Rotation: Perspective',
    patch: { shapeRotation3d: 12, shapeRotation3dY: -18 },
  },
  {
    id: 'isometric',
    label: '3-D Rotation: Isometric',
    patch: { shapeRotation3d: 24, shapeRotation3dY: 24 },
  },
  {
    id: 'intense',
    label: 'Intense (shadow + bevel)',
    patch: { shapeShadow: true, shapeBevel: true },
  },
];

// --- Fill / effects projection ----------------------------------------------

export const TEXTURE_PATTERNS: Record<SlideShape['texture'], string> = {
  none: '',
  dots: 'radial-gradient(circle, rgba(255,255,255,0.45) 1.5px, transparent 1.6px)',
  diagonal: 'repeating-linear-gradient(45deg, rgba(255,255,255,0.35) 0 4px, transparent 4px 10px)',
  grid: 'linear-gradient(rgba(255,255,255,0.35) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.35) 1px, transparent 1px)',
  cross:
    'repeating-linear-gradient(45deg, rgba(255,255,255,0.3) 0 3px, transparent 3px 9px), repeating-linear-gradient(-45deg, rgba(255,255,255,0.3) 0 3px, transparent 3px 9px)',
  waves:
    'repeating-radial-gradient(circle at 0 50%, transparent 0 8px, rgba(255,255,255,0.35) 8px 10px)',
};

/** CSS background for a shape fill (solid / gradient / picture / texture). */
export function fillCss(shape: SlideShape): { background: string; backgroundSize?: string } {
  switch (shape.fillType) {
    case 'none':
      return { background: 'transparent' };
    case 'gradient':
      return {
        background: `linear-gradient(${shape.gradientAngle}deg, ${shape.gradientFrom}, ${shape.gradientTo})`,
      };
    case 'picture':
      return shape.fillImageDataUrl
        ? { background: `center / cover no-repeat url("${shape.fillImageDataUrl}")` }
        : { background: shape.fill };
    case 'texture': {
      const pattern = TEXTURE_PATTERNS[shape.texture];
      return pattern
        ? { background: `${pattern}, ${shape.fill}`, backgroundSize: '14px 14px, auto' }
        : { background: shape.fill };
    }
    default:
      return { background: shape.fill };
  }
}

/** CSS filter / shadow / transform extras for shape effects. */
export function shapeEffectCss(shape: SlideShape): Record<string, string> {
  const filters: string[] = [];
  if (shape.shapeShadow) filters.push('drop-shadow(4px 5px 4px rgba(0,0,0,0.45))');
  if (shape.shapeGlow)
    filters.push(
      `drop-shadow(0 0 10px ${shape.fill === 'transparent' ? shape.color : shape.fill})`,
    );
  if (shape.shapeSoftEdges) filters.push('blur(1.2px)');
  const css: Record<string, string> = {};
  if (filters.length) css.filter = filters.join(' ');
  if (shape.shapeBevel)
    css.boxShadow = 'inset 2px 2px 4px rgba(255,255,255,0.55), inset -3px -3px 5px rgba(0,0,0,0.4)';
  if (shape.shapeReflection)
    css.WebkitBoxReflect = 'below 2px linear-gradient(transparent 62%, rgba(255,255,255,0.35))';
  return css;
}

/** Extra transform for 3-D rotation, appended to rotate/flip. */
export function shapeTransform3d(shape: SlideShape): string {
  if (!shape.shapeRotation3d && !shape.shapeRotation3dY) return '';
  return ` perspective(700px) rotateX(${shape.shapeRotation3d}deg) rotateY(${shape.shapeRotation3dY}deg)`;
}

// --- Arrange: align / distribute / rotate / group ----------------------------

export type AlignRelativeTo = 'slide' | 'selection';

/** Align shapes to the slide or to the selection bounding box. */
export function alignShapes(
  shapes: SlideShape[],
  ids: string[],
  mode: AlignMode,
  relativeTo: AlignRelativeTo,
  deck: Pick<SlideDeck, 'widthIn' | 'heightIn'>,
): SlideShape[] {
  const targets = shapes.filter((s) => ids.includes(s.id));
  if (targets.length === 0) return shapes;
  const box =
    relativeTo === 'slide' || targets.length === 1
      ? { x: 0, y: 0, w: deck.widthIn, h: deck.heightIn }
      : {
          x: Math.min(...targets.map((s) => s.x)),
          y: Math.min(...targets.map((s) => s.y)),
          w: Math.max(...targets.map((s) => s.x + s.w)) - Math.min(...targets.map((s) => s.x)),
          h: Math.max(...targets.map((s) => s.y + s.h)) - Math.min(...targets.map((s) => s.y)),
        };
  return shapes.map((shape) => {
    if (!ids.includes(shape.id)) return shape;
    switch (mode) {
      case 'left':
        return { ...shape, x: box.x };
      case 'center':
        return { ...shape, x: box.x + (box.w - shape.w) / 2 };
      case 'right':
        return { ...shape, x: box.x + box.w - shape.w };
      case 'top':
        return { ...shape, y: box.y };
      case 'middle':
        return { ...shape, y: box.y + (box.h - shape.h) / 2 };
      case 'bottom':
        return { ...shape, y: box.y + box.h - shape.h };
      default:
        return shape;
    }
  });
}

/** Distribute shapes with equal gaps; the outermost shapes stay put. */
export function distributeShapes(
  shapes: SlideShape[],
  ids: string[],
  axis: 'horizontal' | 'vertical',
): SlideShape[] {
  const targets = shapes
    .filter((s) => ids.includes(s.id))
    .sort((a, b) => (axis === 'horizontal' ? a.x - b.x : a.y - b.y));
  if (targets.length < 3) return shapes;
  const start = axis === 'horizontal' ? targets[0].x : targets[0].y;
  const last = targets[targets.length - 1];
  const end = axis === 'horizontal' ? last.x + last.w : last.y + last.h;
  const totalSize = targets.reduce((sum, s) => sum + (axis === 'horizontal' ? s.w : s.h), 0);
  const gap = (end - start - totalSize) / (targets.length - 1);
  const positions = new Map<string, number>();
  let cursor = start;
  for (const shape of targets) {
    positions.set(shape.id, cursor);
    cursor += (axis === 'horizontal' ? shape.w : shape.h) + gap;
  }
  return shapes.map((shape) => {
    const pos = positions.get(shape.id);
    if (pos === undefined) return shape;
    return axis === 'horizontal' ? { ...shape, x: pos } : { ...shape, y: pos };
  });
}

export type RotateMode = 'right90' | 'left90' | 'flipH' | 'flipV';

/** Rotate 90° L/R or flip the given shapes (exact angle lives on the shape). */
export function rotateShapes(shapes: SlideShape[], ids: string[], mode: RotateMode): SlideShape[] {
  return shapes.map((shape) => {
    if (!ids.includes(shape.id)) return shape;
    switch (mode) {
      case 'right90':
        return { ...shape, rotation: (shape.rotation + 90) % 360 };
      case 'left90':
        return { ...shape, rotation: (shape.rotation + 270) % 360 };
      case 'flipH':
        return { ...shape, flipH: !shape.flipH };
      case 'flipV':
        return { ...shape, flipV: !shape.flipV };
      default:
        return shape;
    }
  });
}

/** Group shapes under one group id; returns the new shapes + group id. */
export function groupShapes(
  shapes: SlideShape[],
  ids: string[],
): { shapes: SlideShape[]; groupId: string } {
  const groupId = ids.length > 1 ? newSlideId() : '';
  return {
    groupId,
    shapes: shapes.map((s) => (ids.includes(s.id) ? { ...s, groupId } : s)),
  };
}

export function ungroupShapes(shapes: SlideShape[], ids: string[]): SlideShape[] {
  const groups = new Set(
    shapes.filter((s) => ids.includes(s.id) && s.groupId).map((s) => s.groupId),
  );
  return shapes.map((s) => (groups.has(s.groupId) ? { ...s, groupId: '' } : s));
}

/** All shape ids in the same group as `id` (just itself when ungrouped). */
export function groupMemberIds(shapes: SlideShape[], id: string): string[] {
  const shape = shapes.find((s) => s.id === id);
  if (!shape?.groupId) return [id];
  return shapes.filter((s) => s.groupId === shape.groupId).map((s) => s.id);
}

export interface SelectionPaneRow {
  id: string;
  name: string;
  kind: SlideShape['kind'];
  geometry: string;
  hidden: boolean;
  locked: boolean;
  groupId: string;
}

/** Selection pane rows: topmost shape first (PowerPoint order). */
export function selectionPaneRows(shapes: SlideShape[]): SelectionPaneRow[] {
  return [...shapes].reverse().map((s) => ({
    id: s.id,
    name: s.name || s.kind,
    kind: s.kind,
    geometry: s.geometry,
    hidden: s.hidden,
    locked: s.locked,
    groupId: s.groupId,
  }));
}

/** Move a shape one step in z-order from the selection pane. */
export function moveShapeInZOrder(
  shapes: SlideShape[],
  id: string,
  direction: 'up' | 'down',
): SlideShape[] {
  const index = shapes.findIndex((s) => s.id === id);
  const target = direction === 'up' ? index + 1 : index - 1;
  if (index < 0 || target < 0 || target >= shapes.length) return shapes;
  const next = [...shapes];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}
