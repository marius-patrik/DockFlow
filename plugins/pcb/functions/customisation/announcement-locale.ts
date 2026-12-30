import type { AnnouncementLocale } from './pcb-help';

export const announcementLocale = (locale: string): AnnouncementLocale =>
  locale.startsWith('cs') ? 'cs' : locale.startsWith('sk') ? 'sk' : 'en';
