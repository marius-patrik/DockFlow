import { isShellElementPlaced } from '@/lib/shell-layout';
import { useAppStore } from '@/store/app-store';

/** Language submenu inside the account dropdown (= account, signed in). */
export function useLanguageElementPlaced(): boolean {
  return useAppStore(
    (state) =>
      state.shellLayoutCustomized && isShellElementPlaced(state.shellLayout, 'language-menu'),
  );
}
