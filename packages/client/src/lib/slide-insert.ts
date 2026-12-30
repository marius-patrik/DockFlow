import { iconSvg } from './slide-insert-icon-svg';
import { stockSvg } from './slide-insert-stock-svg';

/** Insert §3.1 engine (slice 10): tables (grid/dialog/drawn/embedded
 * sheet), pictures (device/stock/online/icons/screenshot), photo
 * album, placeholder + replace. Pure, shared client/server. */

export const TABLE_GRID_COLS = 10;

export const TABLE_GRID_ROWS = 8;

export const TABLE_MAX_COLS = 20;

export const TABLE_MAX_ROWS = 50;

/** Built-in stock catalogue: generated SVG art, licence-safe, offline. */
export interface StockImage {
  id: string;
  title: string;
  category: string;
  keywords: string;
  dataUrl: string;
}

const STOCK_DEFS: [string, string, string, string, string, string][] = [
  [
    'mountain-dawn',
    'Mountain dawn',
    'Nature',
    'mountain sunrise landscape peak',
    '#f59e0b',
    '#7c2d12',
  ],
  ['ocean-waves', 'Ocean waves', 'Nature', 'sea ocean water waves coast', '#0ea5e9', '#164e63'],
  ['forest-leaf', 'Forest leaf', 'Nature', 'leaf forest green plant', '#22c55e', '#14532d'],
  [
    'growth-chart',
    'Growth chart',
    'Business',
    'growth chart bars success finance',
    '#2563eb',
    '#172554',
  ],
  ['team-grid', 'Team grid', 'Business', 'team people network collaboration', '#8b5cf6', '#2e1065'],
  [
    'orbit-tech',
    'Orbit tech',
    'Technology',
    'orbit space technology network',
    '#06b6d4',
    '#083344',
  ],
  ['circuit-grid', 'Circuit grid', 'Technology', 'circuit chip grid digital', '#334155', '#020617'],
  [
    'sunset-hills',
    'Sunset hills',
    'Nature',
    'sunset hills evening landscape',
    '#f97316',
    '#581c87',
  ],
  [
    'abstract-waves',
    'Abstract waves',
    'Abstract',
    'abstract waves gradient background',
    '#ec4899',
    '#500724',
  ],
  [
    'abstract-orbit',
    'Abstract orbit',
    'Abstract',
    'abstract circles orbit background',
    '#6366f1',
    '#1e1b4b',
  ],
  ['city-bars', 'City skyline', 'Business', 'city skyline buildings urban', '#475569', '#0f172a'],
  ['leaf-light', 'Leaf light', 'Abstract', 'leaf light minimal background', '#84cc16', '#365314'],
];

const STOCK_MOTIFS = ['sun', 'waves', 'leaf', 'bars', 'grid', 'orbit'];

export const STOCK_CATEGORIES = ['All', 'Nature', 'Business', 'Technology', 'Abstract'];

export const STOCK_IMAGES: StockImage[] = STOCK_DEFS.map(
  ([id, title, category, keywords, from, to], i) => ({
    id,
    title,
    category,
    keywords,
    dataUrl: stockSvg(from, to, STOCK_MOTIFS[i % STOCK_MOTIFS.length] ?? ''),
  }),
);

/** Icons-as-pictures: simple built-in glyphs inserted as image shapes. */
export interface IconPicture {
  id: string;
  title: string;
  dataUrl: string;
}

export const ICON_PICTURES: IconPicture[] = [
  [
    'star',
    'Star',
    '<path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6-5.4-3-5.4 3 1.1-6L3.2 9.4l6.1-.8z"/>',
    '#f59e0b',
  ],
  [
    'heart',
    'Heart',
    '<path d="M12 20s-7-4.5-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.5-9 9-9 9z"/>',
    '#ef4444',
  ],
  ['check', 'Check', '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9"/>', '#22c55e'],
  [
    'idea',
    'Idea',
    '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 1 4 10c-.7.6-1 1.2-1 2h-6c0-.8-.3-1.4-1-2a6 6 0 0 1 4-10z"/>',
    '#eab308',
  ],
  ['chart', 'Chart', '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>', '#2563eb'],
  [
    'globe',
    'Globe',
    '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.7 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.7-3.8-9S9.5 5.6 12 3z"/>',
    '#0891b2',
  ],
  [
    'mail',
    'Mail',
    '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    '#7c3aed',
  ],
  ['shield', 'Shield', '<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/>', '#0f766e'],
].map(([id = '', title = '', path = '', color = '']) => ({
  id,
  title,
  dataUrl: iconSvg(path, color),
}));

export interface OnlinePicture {
  id: string;
  title: string;
  url: string;
  thumbnail: string;
  creator: string;
  licence: string;
  width: number;
  height: number;
}

export const ONLINE_PICTURE_PROVIDERS = [
  { id: 'openverse', label: 'Openverse (Creative Commons)', status: 'ready' },
  { id: 'bing', label: 'Bing image search', status: 'needs-key' },
  { id: 'onedrive', label: 'OneDrive / SharePoint', status: 'needs-account' },
] as const;

export interface PhotoAlbumImage {
  dataUrl: string;
  caption: string;
  rotation: number;
  brightness: number;
  contrast: number;
  grayscale: boolean;
}

export interface PhotoAlbumOptions {
  title: string;
  perSlide: 1 | 2 | 4;
  frameShape: 'rect' | 'rounded' | 'oval';
  captions: boolean;
}
