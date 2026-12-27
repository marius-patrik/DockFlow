import { ClipboardList, ClipboardPaste, Scissors, TextSelect } from 'lucide-react';
import { Copy } from '@/components/AnimatedIcon';
import {
  insertIntoEditable,
  openClipboardManager,
  readClipboardPayload,
  selectAllIn,
  writeClipboardRich,
  writeClipboardText,
} from '@/lib/clipboard';
import { bindingLabel, formatBinding } from '@/lib/keybindings';
import type { ToolbarAction } from '@/lib/toolbar';
import type { MenuState } from './menu-state';

/** Cut/copy/paste/select-all against the provider or the editable target. */
export async function runClipboardAction(
  menu: MenuState,
  editableWritable: boolean,
  action: 'cut' | 'copy' | 'paste' | 'selectAll',
): Promise<void> {
  const provider = menu.provider;
  const editable = menu.editable;
  const providerAction = provider?.[action];
  if (providerAction) {
    await providerAction(menu.target);
    return;
  }
  if (action === 'selectAll') {
    selectAllIn(editable);
    return;
  }
  if (action === 'paste') {
    if (!editable) return;
    const payload = await readClipboardPayload();
    if (payload) insertIntoEditable(editable, payload);
    return;
  }
  // cut / copy
  if (!menu.selection) return;
  if (menu.sensitive) {
    // Copying out of a password field: allow the system clipboard,
    // never record it in history.
    await writeClipboardText(menu.selection, { history: false });
  } else if (menu.selectionHtml && menu.selectionHtml !== menu.selection) {
    await writeClipboardRich(
      { text: menu.selection, html: menu.selectionHtml },
      { source: action === 'cut' ? 'Cut' : 'Copy' },
    );
  } else {
    await writeClipboardText(menu.selection, {
      source: action === 'cut' ? 'Cut' : 'Copy',
    });
  }
  if (action === 'cut' && editable && editableWritable) {
    editable.focus();
    if (!document.execCommand('delete')) {
      insertIntoEditable(editable, { text: '' });
    }
  }
}

export interface ClipboardEnablement {
  canCut: boolean;
  canCopy: boolean;
  canPaste: boolean;
  canSelectAll: boolean;
}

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
