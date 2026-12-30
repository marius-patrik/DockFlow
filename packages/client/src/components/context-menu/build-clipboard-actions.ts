import { ClipboardList, ClipboardPaste, Scissors, TextSelect } from 'lucide-react';
import { Copy } from '@/components/AnimatedIcon';
import { bindingLabel } from '@/lib/binding-label';
import { openClipboardManager } from '@/lib/clipboard';
import { formatBinding } from '@/lib/format-binding';
import type { ToolbarAction } from '@/lib/toolbar';
import type { ClipboardEnablement } from './clipboard-actions';

/** The clipboard section actions, enablement reflecting the click target. */
export function buildClipboardActions(
  enablement: ClipboardEnablement,
  onAction: (action: 'cut' | 'copy' | 'paste' | 'selectAll') => void,
): ToolbarAction[] {
  const { canCut, canCopy, canPaste, canSelectAll } = enablement;
  const shortcutLabel = (commandId: string) => bindingLabel(commandId) || undefined;
  const clipboardAction = onAction;
  return [
    {
      id: 'clipboard.cut',
      label: 'Cut',
      icon: Scissors,
      disabled: !canCut,
      shortcut: formatBinding('mod+x'),
      onSelect: () => void clipboardAction('cut'),
    },
    {
      id: 'clipboard.copy',
      label: 'Copy',
      icon: Copy,
      disabled: !canCopy,
      shortcut: formatBinding('mod+c'),
      onSelect: () => void clipboardAction('copy'),
    },
    {
      id: 'clipboard.paste',
      label: 'Paste',
      icon: ClipboardPaste,
      disabled: !canPaste,
      shortcut: formatBinding('mod+v'),
      onSelect: () => void clipboardAction('paste'),
    },
    {
      id: 'clipboard.select-all',
      label: 'Select all',
      icon: TextSelect,
      disabled: !canSelectAll,
      shortcut: formatBinding('mod+a'),
      onSelect: () => void clipboardAction('selectAll'),
    },
    {
      id: 'clipboard.history',
      label: 'Clipboard history…',
      icon: ClipboardList,
      separatorBefore: true,
      shortcut: shortcutLabel('edit.clipboard-history'),
      onSelect: openClipboardManager,
    },
  ];
}
