import type { BoardGraphicKind } from '@dockflow/lib/pcb/board';

/** New board graphic text sizes (mm, board geometry). */
export const BOARD_TEXT_FONT_SIZE_MM = 1.5;

export const BOARD_TEXTBOX_FONT_SIZE_MM = 1.2;

export type Point = [number, number];

export const KINDS: BoardGraphicKind[] = [
  'line',
  'rect',
  'circle',
  'arc',
  'text',
  'textbox',
  'polygon',
  'dimension',
  'barcode',
  'image',
  'table',
];

export interface OutlineReport {
  closed: boolean;
  loops: number;
  areaMm2: number;
  perimeterMm: number;
  openEnds: Point[];
  items: number;
  message: string;
}

export const UNIT_FACTOR = { mm: 1, mil: 1000 / 25.4, inch: 1 / 25.4 } as const;

export interface DimensionGeometry {
  value: number;
  text: string;
  lines: Array<[Point, Point]>;
  arrows: Array<{ tip: Point; angle: number }>;
  textAt: Point;
  textAngle: number;
}

// Code 39 element patterns (wide=1) for 0-9 A-Z - . space $ / + % *
export const CODE39: Record<string, string> = {
  '0': '000110100',
  '1': '100100001',
  '2': '001100001',
  '3': '101100000',
  '4': '000110001',
  '5': '100110000',
  '6': '001110000',
  '7': '000100101',
  '8': '100100100',
  '9': '001100100',
  A: '100001001',
  B: '001001001',
  C: '101001000',
  D: '000011001',
  E: '100011000',
  F: '001011000',
  G: '000001101',
  H: '100001100',
  I: '001001100',
  J: '000011100',
  K: '100000011',
  L: '001000011',
  M: '101000010',
  N: '000010011',
  O: '100010010',
  P: '001010010',
  Q: '000000111',
  R: '100000110',
  S: '001000110',
  T: '000010110',
  U: '110000001',
  V: '011000001',
  W: '111000000',
  X: '010010001',
  Y: '110010000',
  Z: '011010000',
  '-': '010000101',
  '.': '110000100',
  ' ': '011000100',
  $: '010101000',
  '/': '010100010',
  '+': '010001010',
  '%': '000101010',
  '*': '010010100',
};

export const EAN_L = [
  '0001101',
  '0011001',
  '0010011',
  '0111101',
  '0100011',
  '0110001',
  '0101111',
  '0111011',
  '0110111',
  '0001011',
];

export const EAN_G = [
  '0100111',
  '0110011',
  '0011011',
  '0100001',
  '0011101',
  '0111001',
  '0000101',
  '0010001',
  '0001001',
  '0010111',
];

export const EAN_R = EAN_L.map((code) =>
  code
    .split('')
    .map((bit) => (bit === '1' ? '0' : '1'))
    .join(''),
);

export const EAN_PARITY = [
  'LLLLLL',
  'LLGLGG',
  'LLGGLG',
  'LLGGGL',
  'LGLLGG',
  'LGGLLG',
  'LGGGLL',
  'LGLGLG',
  'LGLGGL',
  'LGGLGL',
];
