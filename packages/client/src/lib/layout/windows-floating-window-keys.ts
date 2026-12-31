import { api } from './set-api';

/** Stacking key for a floating window: its first panel id (stable across tab switches). */
export function floatingWindowKeys(): string[] {
  return (api?.groups ?? [])
    .filter((group) => group.api.location.type === 'floating' && group.panels.length > 0)
    .map((group) => group.panels[0]?.id ?? '');
}
