import '@dockflow/plugin-code/functions/monaco';
import {
  readClipboardText,
  registerClipboardProvider,
  writeClipboardText,
} from '@dockflow/lib/clipboard';
import * as monaco from 'monaco-editor';

/**
 * Register cut/copy/paste/select-all for a Monaco editor with the global
 * context menu (lib/clipboard provider registry), so right-click in code
 * editors uses Dockflow's menu + history instead of Monaco's own.
 * Call from onMount; returns a disposer for editor.onDidDispose.
 */
export function registerMonacoClipboard(editor: monaco.editor.IStandaloneCodeEditor): () => void {
  const node = editor.getDomNode();
  if (!node) return () => undefined;
  const selectionText = () => {
    const selection = editor.getSelection();
    const model = editor.getModel();
    if (!selection || !model || selection.isEmpty()) return '';
    return model.getValueInRange(selection);
  };
  const readOnly = () => Boolean(editor.getOption(monaco.editor.EditorOption.readOnly));
  return registerClipboardProvider(node, {
    canCut: () => !readOnly() && Boolean(selectionText()),
    canCopy: () => Boolean(selectionText()),
    canPaste: () => !readOnly(),
    canSelectAll: () => true,
    copy: async () => {
      const text = selectionText();
      if (text) await writeClipboardText(text, { source: 'Code editor' });
      editor.focus();
    },
    cut: async () => {
      const text = selectionText();
      if (!text || readOnly()) return;
      await writeClipboardText(text, { source: 'Code editor (cut)' });
      editor.trigger('clipboard', 'editor.action.clipboardCutAction', null);
      editor.focus();
    },
    paste: async () => {
      const text = await readClipboardText();
      if (text === null) return;
      editor.focus();
      editor.trigger('keyboard', 'type', { text });
    },
    selectAll: () => {
      editor.focus();
      editor.setSelection(editor.getModel()?.getFullModelRange() ?? new monaco.Range(1, 1, 1, 1));
    },
  });
}
