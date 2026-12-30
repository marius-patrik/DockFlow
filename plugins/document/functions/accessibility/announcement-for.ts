import type { AnnouncementEvent } from './a11y-report-types';

/** Screen-reader announcement text for editor events (aria-live). */
export function announcementFor(event: AnnouncementEvent): string {
  switch (event.kind) {
    case 'selection':
      return event.text.trim()
        ? `Selected: ${event.text.trim().slice(0, 120)}`
        : 'Selection cleared';
    case 'formatting':
      return `Formatting: ${event.description}`;
    case 'comment':
      return `Comment by ${event.author || 'unknown'}: ${event.text.slice(0, 160)}`;
    case 'revision':
      return `Revision: ${event.description}`;
    case 'field-result':
      return `Field ${event.instruction} updated: ${event.result.slice(0, 120)}`;
    case 'check-complete':
      return `Accessibility check complete: ${event.errors} errors, ${event.warnings} warnings, ${event.tips} tips.`;
  }
}
