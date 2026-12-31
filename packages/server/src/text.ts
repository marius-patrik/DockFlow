import { cellToText } from './cell-to-text';
import type { FnValue } from './sheet-functions-shared';

export const text = (v: FnValue | undefined) => cellToText(v ?? null);
