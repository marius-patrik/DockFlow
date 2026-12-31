import type { SheetChartType } from '../sheet-model';

export const isPercentStacked = (type: SheetChartType) => type.includes('PercentStacked');
