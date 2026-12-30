import type { HeaderFooterZones } from '@/lib/document-types';
import { EMPTY_ZONES } from './header-footer';
import { zoneText } from './header-footer-zone-text';

export function normalizeZones(value: unknown): HeaderFooterZones {
  if (!value || typeof value !== 'object') return { ...EMPTY_ZONES };
  const raw = value as Partial<HeaderFooterZones>;
  return { left: zoneText(raw.left), center: zoneText(raw.center), right: zoneText(raw.right) };
}
