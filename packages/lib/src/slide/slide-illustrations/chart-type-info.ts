import type { ChartTypeId, ChartTypeInfo } from '@dockflow/lib/slide/slide-illustrations/part-01';
import { CHART_TYPES } from '@dockflow/lib/slide/slide-illustrations/part-02';

export function chartTypeInfo(id: ChartTypeId): ChartTypeInfo {
  return (CHART_TYPES.find((c) => c.id === id) ?? CHART_TYPES[0])!;
}
