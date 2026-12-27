import type { OsNotificationInput } from './os-notification-preferences';

export interface OsNotificationPayload {
  title: string;
  body: string;
  tag: string;
  silent: boolean;
}

function collapse(value: unknown, cap: number): string {
  if (typeof value !== 'string') return '';
  const text = value.replace(/\s+/g, ' ').trim();
  if (text.length <= cap) return text;
  return `${text.slice(0, cap - 1).trimEnd()}…`;
}

/**
 * Toast → OS banner payload. Title/body are whitespace-collapsed
 * and capped (120/240 chars, ellipsis on truncation) so a huge
 * error string cannot become a wall of banner. The tag is stable
 * per toast id, so an update replaces its banner instead of
 * stacking a second one. Silent because the phase-24 cue system
 * owns sound; an OS chime on top would double-announce.
 */
export function osNotificationPayload(input: OsNotificationInput): OsNotificationPayload {
  const title = collapse(input.title, 120);
  return {
    title,
    body: collapse(input.description, 240),
    tag: input.id
      ? `dockflow-toast-${input.id}`
      : `dockflow-toast-${input.type ?? 'info'}-${title}`,
    silent: true,
  };
}
