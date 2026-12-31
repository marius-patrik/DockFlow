import { bindingLabel } from '@/lib/binding-label';
import { useKeybindingsVersion } from '@/lib/use-keybindings-version';

export function usePaletteBinding(): string {
  useKeybindingsVersion();
  return bindingLabel('palette.open');
}
