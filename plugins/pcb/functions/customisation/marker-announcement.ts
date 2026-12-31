import { announcementLocale } from './announcement-locale';
import { fillTemplate } from './fill-template';
import { ANNOUNCEMENT_TEMPLATES } from './pcb-help';

export function markerAnnouncement(
  markers: Array<{ severity: string; message: string }>,
  check: string,
  locale: string,
): string {
  const templates = ANNOUNCEMENT_TEMPLATES[announcementLocale(locale)];
  if (markers.length === 0) return fillTemplate(templates.clean, { check });
  const first = markers[0]!;
  return fillTemplate(templates.marker, { severity: first.severity, message: first.message });
}
