import { finite } from './view-system-finite';

export const snapToPixel = (value: number): number => Math.round(finite(value, 0));
