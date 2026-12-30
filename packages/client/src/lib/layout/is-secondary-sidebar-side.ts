import type { SecondarySidebarSide } from '@/store/app-store';

export function isSecondarySidebarSide(value: unknown): value is SecondarySidebarSide {
  return value === 'left' || value === 'right';
}
