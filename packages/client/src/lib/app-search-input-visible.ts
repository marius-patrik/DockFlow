import type { AppSearchInputsMode } from '@/lib/resolve-app-search-inputs';

export function appSearchInputVisible(mode: AppSearchInputsMode, omnibarVisible: boolean): boolean {
  if (mode === 'always') return true;
  if (mode === 'never') return false;
  return !omnibarVisible;
}
