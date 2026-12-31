import { ANNOUNCE_TEXT, type CadAnnouncementEvent, type CadLocale } from './accessibility';

export function cadAnnouncement(
  event: CadAnnouncementEvent,
  locale: CadLocale,
): { politeness: 'polite' | 'assertive'; text: string } {
  const render = ANNOUNCE_TEXT[event.kind][locale] as (e: CadAnnouncementEvent) => string;
  return {
    politeness: event.kind === 'recompute-error' ? 'assertive' : 'polite',
    text: render(event),
  };
}
