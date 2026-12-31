import type { SheetChartType } from '../sheet-model';

export const isStacked = (type: SheetChartType) => type.includes('Stacked');
