import type { IndexMark } from './references';
import { str } from './references-str';

export function normalizeIndexMark(value: unknown): IndexMark {
  const v = (value ?? {}) as Record<string, unknown>;
  return {
    main: str(v.main, 500),
    sub: str(v.sub, 500),
    crossReference: str(v.crossReference, 500),
    pageRange: v.pageRange === true,
  };
}
