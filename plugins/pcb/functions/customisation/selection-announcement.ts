import { announcementLocale } from './announcement-locale';
import { fillTemplate } from './fill-template';
import { formatMeasurement } from './format-measurement';
import { ANNOUNCEMENT_TEMPLATES } from './pcb-help';
import type { MeasurementUnit } from './pcb-themes';

export function selectionAnnouncement(
  selection: { label: string; x: number; y: number } | null,
  locale: string,
  unit: MeasurementUnit = 'mm',
  decimals = 2,
): string {
  const templates = ANNOUNCEMENT_TEMPLATES[announcementLocale(locale)];
  if (!selection) return templates.cleared;
  return fillTemplate(templates.selected, {
    label: selection.label,
    x: formatMeasurement(selection.x, unit, locale, decimals),
    y: formatMeasurement(selection.y, unit, locale, decimals),
  });
}
