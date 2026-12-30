import { announcementLocale } from './announcement-locale';
import { fillTemplate } from './fill-template';
import { ANNOUNCEMENT_TEMPLATES } from './pcb-help';

export function netAnnouncement(name: string, connections: number, locale: string): string {
  return fillTemplate(ANNOUNCEMENT_TEMPLATES[announcementLocale(locale)].net, {
    name,
    count: new Intl.NumberFormat(locale).format(connections),
  });
}
