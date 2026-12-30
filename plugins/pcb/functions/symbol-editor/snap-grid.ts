import { GRID } from './symbol-editor-types';

export const snapGrid = (value: number) => Math.round(value / GRID) * GRID;
