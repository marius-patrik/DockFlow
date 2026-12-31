import { adjustSpan } from '@dockflow/lib/sheet/adjust-span';
import type { AxisEdit } from '@dockflow/lib/sheet/sheet-reference-rewrite';

export function shiftDimensionData<T extends { hd?: number | undefined }>(
  data: Record<string, T>,
  edit: AxisEdit,
): Record<string, T> {
  const next: Record<string, T> = {};
  for (const [key, value] of Object.entries(data)) {
    const index = Number(key);
    const span = adjustSpan(index, index, 0, 0, {
      ...edit,
      bandStart: undefined,
      bandEnd: undefined,
    });
    if (span) next[String(span[0])] = value;
  }
  return next;
}
