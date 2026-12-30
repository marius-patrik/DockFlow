import { useSetting } from '@/lib/settings';
import type { TabPlusAlignment } from './GroupHeaderActions';

export function useTabPlusAlignment(): TabPlusAlignment {
  const value = useSetting<string | undefined>('appearance.tabPlusAlignment');
  return value === 'after-tabs' ? 'after-tabs' : 'right';
}
