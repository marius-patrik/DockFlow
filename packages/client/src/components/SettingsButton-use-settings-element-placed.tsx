import { isShellElementPlaced } from '@/lib/shell-layout';
import { useAppStore } from '@/store/app-store';

/** Settings item inside the account dropdown (= account, signed in). */
export function useSettingsElementPlaced(): boolean {
  return useAppStore(
    (state) =>
      state.shellLayoutCustomized && isShellElementPlaced(state.shellLayout, 'settings-button'),
  );
}
