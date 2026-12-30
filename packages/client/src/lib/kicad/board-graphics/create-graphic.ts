import type { BoardGraphic } from '../board';
import { normalizeGraphic } from './normalize-graphic';

export const createGraphic = (input: unknown): BoardGraphic => normalizeGraphic(input);
