import type { VectorNode } from './model';

export type TraceMode = 'color' | 'grayscale' | 'black-white';

export type TraceMethod = 'abutting' | 'overlapping';

export interface TraceOptions {
  mode: TraceMode;
  /** Palette size cap (colour/grayscale modes). */
  colors: number;
  /** 0 tight … 100 loose path fitting. */
  paths: number;
  /** 0 sharp … 100 smooth corners. */
  corners: number;
  /** Ignore regions smaller than this many pixels. */
  noise: number;
  method: TraceMethod;
  ignoreWhite: boolean;
  snapCurvesToLines: boolean;
  createFills: boolean;
  createStrokes: boolean;
  palette: 'automatic' | 'limited' | 'full-tone' | 'document';
  /** Document-library palette (hex) when palette = 'document'. */
  documentColors?: string[];
  threshold: number; // black-white mode, 0..255
}

export const TRACE_PRESETS: Record<string, Partial<TraceOptions>> = {
  'high-fidelity-photo': { mode: 'color', colors: 64, paths: 25, corners: 60, noise: 4 },
  'low-fidelity-photo': { mode: 'color', colors: 16, paths: 55, corners: 50, noise: 12 },
  '3-colors': { mode: 'color', colors: 3, paths: 50, noise: 10 },
  '6-colors': { mode: 'color', colors: 6, paths: 50, noise: 10 },
  '16-colors': { mode: 'color', colors: 16, paths: 45, noise: 8 },
  grayscale: { mode: 'grayscale', colors: 12, paths: 50, noise: 10 },
  'black-and-white': { mode: 'black-white', colors: 2, paths: 40, noise: 6, threshold: 128 },
  outline: {
    mode: 'black-white',
    colors: 2,
    paths: 30,
    noise: 4,
    createStrokes: true,
    createFills: false,
  },
  'sketched-art': { mode: 'grayscale', colors: 6, paths: 70, corners: 80, noise: 20 },
  silhouette: { mode: 'black-white', colors: 2, paths: 60, noise: 40, ignoreWhite: true },
  'line-art': {
    mode: 'black-white',
    colors: 2,
    paths: 25,
    corners: 20,
    noise: 3,
    snapCurvesToLines: true,
  },
  'technical-drawing': {
    mode: 'black-white',
    colors: 2,
    paths: 15,
    corners: 0,
    noise: 2,
    snapCurvesToLines: true,
  },
};

export interface TraceResult {
  nodes: VectorNode[];
  palette: string[];
  regionCount: number;
  anchorCount: number;
}

export type Rgb = [number, number, number];
