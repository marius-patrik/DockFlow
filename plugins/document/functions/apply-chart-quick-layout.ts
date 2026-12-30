import type { DocumentChart } from './chart';
import { normalizeChart } from './normalize-chart';

/** Quick Layout element presets (Word Chart Design > Quick Layout). */
export function applyChartQuickLayout(chart: DocumentChart, layoutId: string): DocumentChart {
  const presets: Record<string, Partial<DocumentChart>> = {
    'layout-1': { legend: 'bottom', dataLabels: 'none', dataTable: false, gridlines: true },
    'layout-2': { legend: 'right', dataLabels: 'value', dataTable: false, gridlines: false },
    'layout-3': { legend: 'none', dataLabels: 'percent', dataTable: false, gridlines: true },
    'layout-4': { legend: 'bottom', dataLabels: 'none', dataTable: true, gridlines: false },
    'layout-5': { legend: 'top', dataLabels: 'category', dataTable: false, gridlines: true },
    'layout-6': { legend: 'none', dataLabels: 'value', dataTable: true, gridlines: false },
  };
  return normalizeChart({ ...chart, ...(presets[layoutId] ?? presets['layout-1']) });
}
