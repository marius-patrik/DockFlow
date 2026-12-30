/**
 * Word Insert > Illustrations > Shapes & Icons engine (parity §3):
 * shape/icon catalogues as data, the DocumentShape model with
 * junk-repair normalisation, deterministic SVG rendering, style
 * gallery presets and icon search. Pure — shared by the editor
 * Shapes bar, the shape node view and the server document.insert.*
 * procedures (auto-MCP). Contract: .agents/notes/requirements/document-shapes-icons.md.
 */

export const SHAPE_CATEGORIES = [
  'lines',
  'rectangles',
  'basic',
  'block-arrows',
  'equation',
  'flowchart',
  'stars-banners',
  'callouts',
] as const;
export type ShapeCategory = (typeof SHAPE_CATEGORIES)[number];

export interface ShapeDefinition {
  id: string;
  category: ShapeCategory;
  /** Unit-box (0..100) SVG path, or a primitive element name. */
  path: string;
  /** Open shapes (lines) render stroke-only with no fill area. */
  open?: boolean;
}

const shape = (
  id: string,
  category: ShapeCategory,
  path: string,
  open = false,
): ShapeDefinition => ({ id, category, path, ...(open ? { open } : {}) });

export const SHAPE_CATALOGUE: ShapeDefinition[] = [
  // Lines
  shape('line', 'lines', 'M2 98 L98 2', true),
  shape('arrow', 'lines', 'M2 50 L98 50', true),
  shape('double-arrow', 'lines', 'M2 50 L98 50', true),
  shape('elbow', 'lines', 'M8 92 L8 50 L92 50', true),
  shape('curve', 'lines', 'M4 84 C 30 10, 70 90, 96 16', true),
  shape('freeform', 'lines', 'M14 78 L38 22 L58 58 L82 30 L90 76 L50 90 Z'),
  // Rectangles
  shape('rectangle', 'rectangles', 'M4 14 H96 V86 H4 Z'),
  shape(
    'rounded-rectangle',
    'rectangles',
    'M22 14 H78 Q96 14 96 32 V68 Q96 86 78 86 H22 Q4 86 4 68 V32 Q4 14 22 14 Z',
  ),
  shape('snip-rectangle', 'rectangles', 'M4 14 H78 L96 32 V86 H4 Z'),
  shape('frame', 'rectangles', 'M4 8 H96 V92 H4 Z M20 24 H80 V76 H20 Z'),
  shape(
    'plaque',
    'rectangles',
    'M18 10 H82 Q96 10 96 24 V76 Q96 90 82 90 H18 Q4 90 4 76 V24 Q4 10 18 10 Z',
  ),
  // Basic shapes
  shape('oval', 'basic', 'M50 6 A44 44 0 1 0 50 94 A44 44 0 1 0 50 6 Z'),
  shape('triangle', 'basic', 'M50 6 L96 92 H4 Z'),
  shape('right-triangle', 'basic', 'M10 8 V92 H92 Z'),
  shape('diamond', 'basic', 'M50 4 L96 50 L50 96 L4 50 Z'),
  shape('pentagon', 'basic', 'M50 4 L96 38 L78 94 H22 L4 38 Z'),
  shape('hexagon', 'basic', 'M28 8 H72 L96 50 L72 92 H28 L4 50 Z'),
  shape('octagon', 'basic', 'M32 6 H68 L94 32 V68 L68 94 H32 L6 68 V32 Z'),
  shape('cross', 'basic', 'M38 6 H62 V38 H94 V62 H62 V94 H38 V62 H6 V38 H38 Z'),
  shape(
    'heart',
    'basic',
    'M50 90 C20 64 6 46 6 30 C6 14 18 6 30 6 C40 6 47 12 50 20 C53 12 60 6 70 6 C82 6 94 14 94 30 C94 46 80 64 50 90 Z',
  ),
  shape('lightning', 'basic', 'M56 2 L18 56 H42 L34 98 L80 40 H54 Z'),
  shape(
    'sun',
    'basic',
    'M50 26 A24 24 0 1 0 50 74 A24 24 0 1 0 50 26 Z M50 2 V14 M50 86 V98 M2 50 H14 M86 50 H98 M16 16 L24 24 M76 76 L84 84 M84 16 L76 24 M24 76 L16 84',
  ),
  shape('moon', 'basic', 'M68 6 A44 44 0 1 0 68 94 A34 44 0 1 1 68 6 Z'),
  shape('cloud', 'basic', 'M28 82 A18 18 0 0 1 30 46 A24 24 0 0 1 74 38 A18 18 0 0 1 76 82 Z'),
  shape(
    'donut',
    'basic',
    'M50 6 A44 44 0 1 0 50 94 A44 44 0 1 0 50 6 Z M50 32 A18 18 0 1 1 50 68 A18 18 0 1 1 50 32 Z',
  ),
  shape(
    'cube',
    'basic',
    'M26 24 L72 10 L92 28 V72 L48 88 L26 72 Z M26 24 L48 40 L92 28 M48 40 V88',
  ),
  shape(
    'cylinder',
    'basic',
    'M16 22 A34 12 0 0 0 84 22 A34 12 0 0 0 16 22 Z M16 22 V78 A34 12 0 0 0 84 78 V22',
  ),
  // Block arrows
  shape('right-arrow', 'block-arrows', 'M6 36 H58 V16 L94 50 L58 84 V64 H6 Z'),
  shape('left-arrow', 'block-arrows', 'M94 36 H42 V16 L6 50 L42 84 V64 H94 Z'),
  shape('up-arrow', 'block-arrows', 'M36 94 V42 H16 L50 6 L84 42 H64 V94 Z'),
  shape('down-arrow', 'block-arrows', 'M36 6 V58 H16 L50 94 L84 58 H64 V6 Z'),
  shape(
    'left-right-arrow',
    'block-arrows',
    'M30 32 V16 L4 50 L30 84 V68 H70 V84 L96 50 L70 16 V32 Z',
  ),
  shape('chevron', 'block-arrows', 'M10 14 H58 L92 50 L58 86 H10 L44 50 Z'),
  shape('pentagon-arrow', 'block-arrows', 'M8 18 H58 L94 50 L58 82 H8 Z'),
  shape('bent-arrow', 'block-arrows', 'M18 94 V44 Q18 22 40 22 H62 V8 L94 34 L62 60 V46 H42 V94 Z'),
  // Equation shapes
  shape('plus', 'equation', 'M40 8 H60 V40 H92 V60 H60 V92 H40 V60 H8 V40 H40 Z'),
  shape('minus', 'equation', 'M8 42 H92 V58 H8 Z'),
  shape(
    'multiply',
    'equation',
    'M24 10 L50 36 L76 10 L90 24 L64 50 L90 76 L76 90 L50 64 L24 90 L10 76 L36 50 L10 24 Z',
  ),
  shape(
    'divide',
    'equation',
    'M10 44 H90 V56 H10 Z M50 14 A9 9 0 1 0 50 32 A9 9 0 1 0 50 14 Z M50 68 A9 9 0 1 0 50 86 A9 9 0 1 0 50 68 Z',
  ),
  shape('equal', 'equation', 'M10 32 H90 V44 H10 Z M10 56 H90 V68 H10 Z'),
  shape(
    'not-equal',
    'equation',
    'M10 32 H90 V44 H10 Z M10 56 H90 V68 H10 Z M62 8 L38 92 H52 L76 8 Z',
  ),
  // Flowchart
  shape('flow-process', 'flowchart', 'M8 20 H92 V80 H8 Z'),
  shape('flow-decision', 'flowchart', 'M50 6 L94 50 L50 94 L6 50 Z'),
  shape('flow-terminator', 'flowchart', 'M30 18 H70 A32 32 0 0 1 70 82 H30 A32 32 0 0 1 30 18 Z'),
  shape('flow-document', 'flowchart', 'M10 14 H90 V74 Q70 92 50 78 Q30 64 10 80 Z'),
  shape('flow-data', 'flowchart', 'M28 16 H94 L72 84 H6 Z'),
  shape('flow-predefined', 'flowchart', 'M8 18 H92 V82 H8 Z M24 18 V82 M76 18 V82'),
  shape('flow-connector', 'flowchart', 'M50 8 A42 42 0 1 0 50 92 A42 42 0 1 0 50 8 Z'),
  shape('flow-manual-input', 'flowchart', 'M10 34 L90 16 V84 H10 Z'),
  // Stars and banners
  shape(
    'star',
    'stars-banners',
    'M50 4 L61 38 L97 38 L68 59 L79 94 L50 72 L21 94 L32 59 L3 38 L39 38 Z',
  ),
  shape(
    'star-6',
    'stars-banners',
    'M50 2 L60 34 L94 24 L68 48 L94 72 L60 64 L50 98 L40 64 L6 72 L32 48 L6 24 L40 34 Z',
  ),
  shape(
    'explosion',
    'stars-banners',
    'M50 2 L58 24 L80 8 L76 32 L98 30 L84 48 L100 62 L78 66 L88 90 L64 78 L52 100 L42 78 L18 90 L26 66 L2 60 L20 46 L4 28 L28 30 L22 6 L42 22 Z',
  ),
  shape(
    'ribbon',
    'stars-banners',
    'M14 30 H86 L74 50 L86 70 H14 L26 50 Z M14 30 L4 22 V78 L14 70 M86 30 L96 22 V78 L86 70',
  ),
  shape(
    'scroll',
    'stars-banners',
    'M22 14 H84 A10 10 0 0 1 84 34 H30 V78 A10 10 0 0 1 10 78 V24 A10 10 0 0 1 22 14 Z',
  ),
  shape('wave', 'stars-banners', 'M4 34 Q26 14 50 34 T96 34 V66 Q74 86 50 66 T4 66 Z'),
  // Callouts
  shape('callout-rectangle', 'callouts', 'M8 8 H92 V62 H52 L34 92 V62 H8 Z'),
  shape(
    'callout-rounded',
    'callouts',
    'M26 8 H74 Q92 8 92 26 V46 Q92 62 74 62 H52 L32 92 V62 H26 Q8 62 8 46 V26 Q8 8 26 8 Z',
  ),
  shape(
    'callout-oval',
    'callouts',
    'M50 8 A42 28 0 1 0 50 64 A42 28 0 1 0 50 8 Z M36 62 L24 92 L52 66 Z',
  ),
  shape(
    'callout-cloud',
    'callouts',
    'M30 66 A16 16 0 0 1 32 36 A22 22 0 0 1 72 30 A16 16 0 0 1 72 66 Z M34 72 A7 7 0 1 0 34 86 A7 7 0 1 0 34 72 Z M22 90 A4 4 0 1 0 22 98 A4 4 0 1 0 22 90 Z',
  ),
  shape('callout-line', 'callouts', 'M8 12 H92 V52 H8 Z M30 52 L18 90', true),
];

export function shapeDefinition(id: string): ShapeDefinition {
  return SHAPE_CATALOGUE.find((entry) => entry.id === id) ?? SHAPE_CATALOGUE[6]!;
}

export interface IconDefinition {
  id: string;
  /** 24x24 stroke path data (Lucide-style geometry, drawn in-house). */
  path: string;
  keywords: string;
}

const icon = (id: string, path: string, keywords: string): IconDefinition => ({
  id,
  path,
  keywords,
});

export const ICON_CATALOGUE: IconDefinition[] = [
  icon('check', 'M4 12.5 L9.5 18 L20 6.5', 'tick done ok áno hotovo'),
  icon(
    'star',
    'M12 3 L14.7 9.3 L21.5 10 L16.4 14.6 L18 21.5 L12 17.8 L6 21.5 L7.6 14.6 L2.5 10 L9.3 9.3 Z',
    'favourite hviezda obľúbené',
  ),
  icon(
    'heart',
    'M12 20.5 C6 16 3 12.6 3 9.3 C3 6.4 5.2 4.5 7.8 4.5 C9.6 4.5 11.2 5.6 12 7.2 C12.8 5.6 14.4 4.5 16.2 4.5 C18.8 4.5 21 6.4 21 9.3 C21 12.6 18 16 12 20.5 Z',
    'love srdce',
  ),
  icon('home', 'M4 11 L12 4 L20 11 M6.5 9.5 V20 H17.5 V9.5', 'house dom'),
  icon('mail', 'M3.5 6 H20.5 V18 H3.5 Z M4 7 L12 13 L20 7', 'email pošta správa'),
  icon(
    'phone',
    'M6 3.5 H9.5 L11 8 L8.8 9.8 A13 13 0 0 0 14.2 15.2 L16 13 L20.5 14.5 V18 A2.5 2.5 0 0 1 18 20.5 A16.5 16.5 0 0 1 3.5 6 A2.5 2.5 0 0 1 6 3.5 Z',
    'call telefón hovor',
  ),
  icon('calendar', 'M4 6 H20 V20 H4 Z M4 10.5 H20 M8 3.5 V7 M16 3.5 V7', 'date kalendár dátum'),
  icon('clock', 'M12 4 A8 8 0 1 0 12 20 A8 8 0 1 0 12 4 Z M12 8 V12 L15.5 14', 'time hodiny čas'),
  icon(
    'search',
    'M10.5 4.5 A6 6 0 1 0 10.5 16.5 A6 6 0 1 0 10.5 4.5 Z M15.2 15.2 L20.5 20.5',
    'find hľadať lupa',
  ),
  icon(
    'settings',
    'M12 9 A3 3 0 1 0 12 15 A3 3 0 1 0 12 9 Z M12 3.5 V6 M12 18 V20.5 M3.5 12 H6 M18 12 H20.5 M6 6 L7.8 7.8 M16.2 16.2 L18 18 M18 6 L16.2 7.8 M7.8 16.2 L6 18',
    'gear nastavenia',
  ),
  icon(
    'user',
    'M12 5 A3.5 3.5 0 1 0 12 12 A3.5 3.5 0 1 0 12 5 Z M5 20.5 C6 16.5 8.8 14.8 12 14.8 C15.2 14.8 18 16.5 19 20.5',
    'person používateľ osoba',
  ),
  icon(
    'users',
    'M9 5.5 A3.2 3.2 0 1 0 9 11.9 A3.2 3.2 0 1 0 9 5.5 Z M2.8 20 C3.6 16.4 6 14.8 9 14.8 C12 14.8 14.4 16.4 15.2 20 M15.5 5.8 A3.2 3.2 0 0 1 15.5 11.6 M17.5 15.2 C19.4 15.9 20.7 17.6 21.2 20',
    'people ľudia tím',
  ),
  icon('file', 'M7 3.5 H14 L19 8.5 V20.5 H7 Z M14 3.5 V8.5 H19', 'document súbor dokument'),
  icon(
    'folder',
    'M3.5 7 A1.5 1.5 0 0 1 5 5.5 H9.5 L11.5 8 H19 A1.5 1.5 0 0 1 20.5 9.5 V18 A1.5 1.5 0 0 1 19 19.5 H5 A1.5 1.5 0 0 1 3.5 18 Z',
    'directory priečinok zložka',
  ),
  icon('download', 'M12 4 V15 M7 10.5 L12 15.5 L17 10.5 M4.5 19.5 H19.5', 'save stiahnuť'),
  icon('upload', 'M12 15 V4 M7 8.5 L12 3.5 L17 8.5 M4.5 19.5 H19.5', 'send nahrať'),
  icon(
    'lock',
    'M6.5 11 H17.5 V20 H6.5 Z M8.5 11 V8 A3.5 3.5 0 0 1 15.5 8 V11 M12 14.8 V17',
    'secure zámok heslo',
  ),
  icon(
    'bell',
    'M6 16.5 V11 A6 6 0 0 1 18 11 V16.5 L19.5 19 H4.5 Z M10 20.8 A2.2 2.2 0 0 0 14 20.8',
    'notification zvonček upozornenie',
  ),
  icon(
    'map-pin',
    'M12 21 C12 21 5.5 15.4 5.5 10 A6.5 6.5 0 0 1 18.5 10 C18.5 15.4 12 21 12 21 Z M12 7.2 A2.8 2.8 0 1 0 12 12.8 A2.8 2.8 0 1 0 12 7.2 Z',
    'location mapa miesto',
  ),
  icon(
    'camera',
    'M4 8 H7 L9 5.5 H15 L17 8 H20 V19 H4 Z M12 9.5 A3.8 3.8 0 1 0 12 17.1 A3.8 3.8 0 1 0 12 9.5 Z',
    'photo fotoaparát fotka',
  ),
  icon(
    'music',
    'M9.5 18.5 V6 L19 4 V16 M9.5 18.5 A3 2.6 0 1 1 6.5 15.9 A3 2.6 0 0 1 9.5 18.5 Z M19 16 A3 2.6 0 1 1 16 13.4 A3 2.6 0 0 1 19 16 Z',
    'song hudba nota',
  ),
  icon(
    'video',
    'M3.5 7 H15.5 V17 H3.5 Z M15.5 10.8 L20.5 7.5 V16.5 L15.5 13.2',
    'film video kamera',
  ),
  icon(
    'book',
    'M5 4.5 H18.5 V19.5 H5 Z M5 4.5 C7 6.2 9.5 6.2 12 4.8 V19.2 C9.5 17.8 7 17.8 5 19.5 M12 4.8 C14.5 6.2 17 6.2 18.5 4.5',
    'read kniha',
  ),
  icon(
    'briefcase',
    'M4 8 H20 V19 H4 Z M9 8 V6 A2 2 0 0 1 11 4 H13 A2 2 0 0 1 15 6 V8 M4 13 H20',
    'work práca taška',
  ),
  icon(
    'globe',
    'M12 4 A8 8 0 1 0 12 20 A8 8 0 1 0 12 4 Z M4.2 9.5 H19.8 M4.2 14.5 H19.8 M12 4 C9.8 6.4 8.8 9 8.8 12 C8.8 15 9.8 17.6 12 20 C14.2 17.6 15.2 15 15.2 12 C15.2 9 14.2 6.4 12 4 Z',
    'world svet web',
  ),
  icon('zap', 'M13 3 L5 13.5 H11 L10 21 L19 10 H13 Z', 'lightning blesk energia'),
  icon(
    'shield',
    'M12 3.5 L19 6 V11.5 C19 16.5 15.8 19.6 12 21 C8.2 19.6 5 16.5 5 11.5 V6 Z M9 11.8 L11.2 14 L15.2 9.6',
    'security štít bezpečnosť',
  ),
  icon(
    'thumbs-up',
    'M7 11 V20 H4.5 V11 Z M7 12.5 L11.5 4.8 C13.4 4.8 14.2 6 13.9 7.8 L13.2 11 H19.5 L18.2 19.2 A1.8 1.8 0 0 1 16.4 20.8 H7',
    'like palec hore',
  ),
  icon('message', 'M4.5 5.5 H19.5 V16 H12 L7 20.5 V16 H4.5 Z', 'agent správa komentár'),
  icon(
    'info',
    'M12 4 A8 8 0 1 0 12 20 A8 8 0 1 0 12 4 Z M12 11 V16.5 M12 7.6 V7.7',
    'information informácie',
  ),
  icon('warning', 'M12 4.5 L21 19.5 H3 Z M12 10 V14.5 M12 16.8 V16.9', 'alert pozor výstraha'),
];

export function iconDefinition(id: string): IconDefinition {
  return ICON_CATALOGUE.find((entry) => entry.id === id) ?? ICON_CATALOGUE[0]!;
}

function fold(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export function searchIcons(query: string): IconDefinition[] {
  const needle = fold(query.trim());
  if (!needle) return ICON_CATALOGUE;
  return ICON_CATALOGUE.filter(
    (entry) => fold(entry.id).includes(needle) || fold(entry.keywords).includes(needle),
  );
}

export const SHAPE_FILL_KINDS = ['solid', 'none', 'gradient'] as const;
export type ShapeFillKind = (typeof SHAPE_FILL_KINDS)[number];
export const SHAPE_OUTLINE_DASHES = ['solid', 'dash', 'dot', 'dash-dot'] as const;
export type ShapeOutlineDash = (typeof SHAPE_OUTLINE_DASHES)[number];
export const SHAPE_EFFECTS = [
  'none',
  'shadow',
  'glow',
  'soft-edge',
  'reflection',
  'bevel',
] as const;
export type ShapeEffect = (typeof SHAPE_EFFECTS)[number];

export interface DocumentShape {
  kind: 'shape' | 'icon';
  shapeId: string;
  text: string;
  widthCm: number;
  heightCm: number;
  rotation: number;
  flipH: boolean;
  flipV: boolean;
  fill: string;
  fillKind: ShapeFillKind;
  gradientTo: string;
  outline: string;
  outlineWidthPt: number;
  outlineDash: ShapeOutlineDash;
  arrowStart: boolean;
  arrowEnd: boolean;
  effect: ShapeEffect;
  styleId: string;
  textDirection: 'horizontal' | 'vertical';
  textAlign: 'left' | 'center' | 'right';
  autofit: boolean;
  marginCm: number;
  altText: string;
}

export interface ShapeStyle {
  id: string;
  fill: string;
  fillKind: ShapeFillKind;
  gradientTo: string;
  outline: string;
  outlineWidthPt: number;
  effect: ShapeEffect;
}

export const SHAPE_STYLES: ShapeStyle[] = [
  {
    id: 'accent',
    fill: '#4472c4',
    fillKind: 'solid',
    gradientTo: '#2f5597',
    outline: '#2f5597',
    outlineWidthPt: 1,
    effect: 'none',
  },
  {
    id: 'accent-gradient',
    fill: '#5b9bd5',
    fillKind: 'gradient',
    gradientTo: '#2f5597',
    outline: '#2f5597',
    outlineWidthPt: 1,
    effect: 'none',
  },
  {
    id: 'warm',
    fill: '#ed7d31',
    fillKind: 'solid',
    gradientTo: '#c55a11',
    outline: '#c55a11',
    outlineWidthPt: 1,
    effect: 'none',
  },
  {
    id: 'green',
    fill: '#70ad47',
    fillKind: 'solid',
    gradientTo: '#548235',
    outline: '#548235',
    outlineWidthPt: 1,
    effect: 'none',
  },
  {
    id: 'grey',
    fill: '#d9d9d9',
    fillKind: 'solid',
    gradientTo: '#bfbfbf',
    outline: '#595959',
    outlineWidthPt: 1,
    effect: 'none',
  },
  {
    id: 'outline-only',
    fill: '#ffffff',
    fillKind: 'none',
    gradientTo: '#ffffff',
    outline: '#262626',
    outlineWidthPt: 1.5,
    effect: 'none',
  },
  {
    id: 'shadowed',
    fill: '#ffc000',
    fillKind: 'solid',
    gradientTo: '#bf9000',
    outline: '#bf9000',
    outlineWidthPt: 1,
    effect: 'shadow',
  },
  {
    id: 'glowing',
    fill: '#7030a0',
    fillKind: 'gradient',
    gradientTo: '#402060',
    outline: '#402060',
    outlineWidthPt: 1,
    effect: 'glow',
  },
];

const HEX = /^#[0-9a-fA-F]{6}$/;

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  const number = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, number));
}

function colour(value: unknown, fallback: string): string {
  return typeof value === 'string' && HEX.test(value) ? value.toLowerCase() : fallback;
}

function oneOf<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  return options.includes(value as T) ? (value as T) : fallback;
}

export function defaultDocumentShape(shapeId = 'rounded-rectangle'): DocumentShape {
  return normalizeDocumentShape({ kind: 'shape', shapeId });
}

export function defaultDocumentIcon(iconId = 'check'): DocumentShape {
  return normalizeDocumentShape({ kind: 'icon', shapeId: iconId, widthCm: 2, heightCm: 2 });
}

export function normalizeDocumentShape(input: unknown): DocumentShape {
  const raw = (input ?? {}) as Partial<DocumentShape>;
  const kind = raw.kind === 'icon' ? 'icon' : 'shape';
  const shapeId =
    kind === 'icon'
      ? iconDefinition(String(raw.shapeId ?? 'check')).id
      : shapeDefinition(String(raw.shapeId ?? 'rounded-rectangle')).id;
  const definition = kind === 'shape' ? shapeDefinition(shapeId) : null;
  const lineLike = definition?.open === true;
  return {
    kind,
    shapeId,
    text: String(raw.text ?? '').slice(0, 2000),
    widthCm: clamp(raw.widthCm, 0.3, 40, kind === 'icon' ? 2 : 6),
    heightCm: clamp(raw.heightCm, 0.3, 40, kind === 'icon' ? 2 : lineLike ? 1.2 : 3.6),
    rotation:
      (((typeof raw.rotation === 'number' && Number.isFinite(raw.rotation) ? raw.rotation : 0) %
        360) +
        360) %
      360,
    flipH: raw.flipH === true,
    flipV: raw.flipV === true,
    fill: colour(raw.fill, '#4472c4'),
    fillKind: oneOf(raw.fillKind, SHAPE_FILL_KINDS, lineLike || kind === 'icon' ? 'none' : 'solid'),
    gradientTo: colour(raw.gradientTo, '#2f5597'),
    outline: colour(raw.outline, kind === 'icon' ? '#262626' : '#2f5597'),
    outlineWidthPt: clamp(raw.outlineWidthPt, 0, 12, kind === 'icon' ? 2 : 1),
    outlineDash: oneOf(raw.outlineDash, SHAPE_OUTLINE_DASHES, 'solid'),
    arrowStart: raw.arrowStart === true || shapeId === 'double-arrow',
    arrowEnd: raw.arrowEnd === true || shapeId === 'arrow' || shapeId === 'double-arrow',
    effect: oneOf(raw.effect, SHAPE_EFFECTS, 'none'),
    styleId: SHAPE_STYLES.some((style) => style.id === raw.styleId) ? String(raw.styleId) : '',
    textDirection: raw.textDirection === 'vertical' ? 'vertical' : 'horizontal',
    textAlign: oneOf(raw.textAlign, ['left', 'center', 'right'] as const, 'center'),
    autofit: raw.autofit !== false,
    marginCm: clamp(raw.marginCm, 0, 2, 0.25),
    altText: String(raw.altText ?? '').slice(0, 500),
  };
}

export function applyShapeStyle(shape: DocumentShape, styleId: string): DocumentShape {
  const style = SHAPE_STYLES.find((entry) => entry.id === styleId);
  if (!style) return normalizeDocumentShape({ ...shape, styleId: '' });
  return normalizeDocumentShape({
    ...shape,
    styleId: style.id,
    fill: style.fill,
    fillKind: shape.kind === 'icon' ? 'none' : style.fillKind,
    gradientTo: style.gradientTo,
    outline: style.outline,
    outlineWidthPt: style.outlineWidthPt,
    effect: style.effect,
  });
}

/** Change shape (or convert an icon to a shape) keeping text/format. */
export function changeShape(shape: DocumentShape, shapeId: string): DocumentShape {
  return normalizeDocumentShape({ ...shape, kind: 'shape', shapeId, styleId: shape.styleId });
}

function escapeXml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

const DASH_ARRAYS: Record<ShapeOutlineDash, string> = {
  solid: '',
  dash: '7 4',
  dot: '1.5 3.5',
  'dash-dot': '8 3.5 1.5 3.5',
};

function effectFilter(shape: DocumentShape, id: string): string {
  switch (shape.effect) {
    case 'shadow':
      return `<filter id="${id}" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="3" dy="3" stdDeviation="2.5" flood-opacity="0.35"/></filter>`;
    case 'glow':
      return `<filter id="${id}" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="0" dy="0" stdDeviation="4" flood-color="${shape.fill}" flood-opacity="0.8"/></filter>`;
    case 'soft-edge':
      return `<filter id="${id}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.6"/></filter>`;
    case 'bevel':
      return `<filter id="${id}" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="1.5" dy="1.5" stdDeviation="0.8" flood-opacity="0.45"/><feDropShadow dx="-1.5" dy="-1.5" stdDeviation="0.8" flood-color="#ffffff" flood-opacity="0.7"/></filter>`;
    default:
      return '';
  }
}

function wrappedLines(text: string, widthCm: number, marginCm: number): string[] {
  const chars = Math.max(4, Math.floor(((widthCm - marginCm * 2) * 10) / 3.4));
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      if (line && line.length + word.length + 1 > chars) {
        lines.push(line);
        line = word;
      } else {
        line = line ? `${line} ${word}` : word;
      }
    }
    lines.push(line);
  }
  return lines.slice(0, 12);
}

/**
 * Deterministic SVG for a shape/icon. Shapes use a 100x100 unit box
 * stretched to width/height (real geometry); icons keep their 24x24
 * aspect. Text is centred (or aligned) inside the margin box.
 */
export function shapeSvg(input: DocumentShape): string {
  const shape = normalizeDocumentShape(input);
  const uid = `${shape.kind}-${shape.shapeId}`.replace(/[^a-z0-9-]/gi, '');
  const gradientId = `grad-${uid}`;
  const filterId = `fx-${uid}`;
  const markerId = `arrow-${uid}`;
  const fill =
    shape.fillKind === 'none'
      ? 'none'
      : shape.fillKind === 'gradient'
        ? `url(#${gradientId})`
        : shape.fill;
  const dash = DASH_ARRAYS[shape.outlineDash];
  const strokeWidth = shape.kind === 'icon' ? shape.outlineWidthPt : shape.outlineWidthPt * 0.9;
  const common =
    `fill="${fill}" fill-rule="evenodd" stroke="${shape.outline}" ` +
    `stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round"` +
    (dash ? ` stroke-dasharray="${dash}"` : '') +
    (shape.arrowStart ? ` marker-start="url(#${markerId})"` : '') +
    (shape.arrowEnd ? ` marker-end="url(#${markerId})"` : '');
  const defs = [
    shape.fillKind === 'gradient'
      ? `<linearGradient id="${gradientId}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shape.fill}"/><stop offset="1" stop-color="${shape.gradientTo}"/></linearGradient>`
      : '',
    effectFilter(shape, filterId),
    shape.arrowStart || shape.arrowEnd
      ? `<marker id="${markerId}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M1 1 L9 5 L1 9 Z" fill="${shape.outline}"/></marker>`
      : '',
  ].join('');
  const filterAttr = effectFilter(shape, filterId) ? ` filter="url(#${filterId})"` : '';

  if (shape.kind === 'icon') {
    const iconDef = iconDefinition(shape.shapeId);
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" role="img" ` +
      `aria-label="${escapeXml(shape.altText || shape.shapeId)}"><defs>${defs}</defs>` +
      `<path d="${iconDef.path}" ${common} fill="${shape.fillKind === 'solid' ? shape.fill : 'none'}"${filterAttr}/></svg>`
    );
  }

  const definition = shapeDefinition(shape.shapeId);
  const lines = shape.text ? wrappedLines(shape.text, shape.widthCm, shape.marginCm) : [];
  const fontSize = shape.autofit
    ? Math.max(6, Math.min(15, 90 / Math.max(1, lines.length * 1.9)))
    : 13;
  const anchor =
    shape.textAlign === 'left' ? 'start' : shape.textAlign === 'right' ? 'end' : 'middle';
  const textX =
    shape.textAlign === 'left'
      ? (shape.marginCm / shape.widthCm) * 100
      : shape.textAlign === 'right'
        ? 100 - (shape.marginCm / shape.widthCm) * 100
        : 50;
  const firstY = 50 - ((lines.length - 1) * fontSize * 0.62) / 2;
  const textSvg = lines.length
    ? `<text x="${textX}" y="${firstY}" text-anchor="${anchor}" dominant-baseline="middle" ` +
      `font-size="${fontSize}" fill="#ffffff" style="paint-order:stroke" stroke="rgba(0,0,0,0.25)" stroke-width="0.6"` +
      (shape.textDirection === 'vertical' ? ` transform="rotate(90 50 50)"` : '') +
      `>${lines
        .map(
          (line, index) =>
            `<tspan x="${textX}" dy="${index === 0 ? 0 : fontSize * 1.24}">${escapeXml(line)}</tspan>`,
        )
        .join('')}</text>`
    : '';
  const reflection =
    shape.effect === 'reflection'
      ? `<use href="#shape-${uid}" transform="translate(0 196) scale(1 -0.92)" opacity="0.28"/>`
      : '';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none" role="img" ` +
    `aria-label="${escapeXml(shape.altText || shape.text || shape.shapeId)}"><defs>${defs}</defs>` +
    `<path id="shape-${uid}" d="${definition.path}" ${common}${filterAttr}/>${reflection}${textSvg}</svg>`
  );
}

/** CSS box for the node view: real cm size, rotation and flips. */
export function shapeBoxStyle(shape: DocumentShape): string {
  const transforms = [
    shape.rotation ? `rotate(${shape.rotation}deg)` : '',
    shape.flipH ? 'scaleX(-1)' : '',
    shape.flipV ? 'scaleY(-1)' : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    `width:${shape.widthCm}cm;height:${shape.heightCm}cm;max-width:100%;` +
    (transforms ? `transform:${transforms};` : '')
  );
}
