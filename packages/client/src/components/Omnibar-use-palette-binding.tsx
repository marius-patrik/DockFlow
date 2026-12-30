import { bindingLabel, useKeybindingsVersion } from '@/lib/keybindings';

export function usePaletteBinding(): string {
  useKeybindingsVersion();
  return bindingLabel('palette.open');
}
