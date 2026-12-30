import type { SecondaryPanelLocation } from '@/store/app-store';
import { SECONDARY_LOCATIONS } from './edge-areas';

export function isSecondaryLocation(value: unknown): value is SecondaryPanelLocation {
  return SECONDARY_LOCATIONS.includes(value as SecondaryPanelLocation);
}
