import {
  insertIntoEditable,
  readClipboardPayload,
  selectAllIn,
  writeClipboardRich,
  writeClipboardText,
} from '@/lib/clipboard';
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
