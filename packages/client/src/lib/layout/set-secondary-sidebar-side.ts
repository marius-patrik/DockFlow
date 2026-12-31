import type { SecondarySidebarSide } from '@/store/app-store';
import { setAreaLocation } from './edge-actions-set-area-location';
import { sidebarArea } from './edge-areas';

export function setSecondarySidebarSide(side: SecondarySidebarSide) {
  setAreaLocation(sidebarArea, side);
}
