export interface BoardView {
  x: number;
  y: number;
  scale: number;
}

export const MIN_SCALE = 0.5;

export const MAX_SCALE = 80;

export const CLICK_THRESHOLD_PX = 4;

export interface LayerPair {
  primary: string;
  secondary: string;
}
