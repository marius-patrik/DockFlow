import { ZONE_MAX } from './header-footer';

export function zoneText(value: unknown): string {
  return typeof value === 'string' ? value.slice(0, ZONE_MAX) : '';
}
