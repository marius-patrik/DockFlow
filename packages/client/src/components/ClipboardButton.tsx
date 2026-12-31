import { ClipboardList } from 'lucide-react';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { bindingLabel } from '@/lib/binding-label';
import { openClipboardManager } from '@/lib/clipboard';
import { useKeybindingsVersion } from '@/lib/use-keybindings-version';
import { useSetting } from '@/lib/use-setting';

/**
 * Shell element button opening the clipboard manager. Split out of ClipboardManager so the
 * eagerly-rendered statusbar button does not pull the history dialog
 * (lazy-loaded by App on first open) into the initial chunk.
 */

/** Shell element button opening the manager. */
export function ClipboardButton({ compact = false }: { compact?: boolean }) {
  useKeybindingsVersion();
  const persist = useSetting<boolean>('clipboard.persist');
  void persist;
  return (
    <Tip content="Clipboard history" shortcut={bindingLabel('edit.clipboard-history') || undefined}>
      <Button
        variant="ghost"
        size={compact ? 'icon-sm' : 'sm'}
        aria-label="Clipboard history"
        onClick={openClipboardManager}
      >
        <ClipboardList className="size-4" />
        {compact ? null : <span>Clipboard</span>}
      </Button>
    </Tip>
  );
}
