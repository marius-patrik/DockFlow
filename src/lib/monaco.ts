import { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import { useEffect } from 'react';
import { readClipboardText, registerClipboardProvider, writeClipboardText } from '@/lib/clipboard';
import { useSetting } from '@/lib/settings';
import { themeColorHex } from '@/lib/theme';
import { useAppStore } from '@/store/app-store';

self.MonacoEnvironment = {
  getWorker: (_workerId, label) => {
    if (label === 'typescript' || label === 'javascript') {
      return new Worker(
        new URL('monaco-editor/language/typescript/ts.worker.js', import.meta.url),
        { type: 'module' },
      );
    }
    if (label === 'json') {
      return new Worker(new URL('monaco-editor/language/json/json.worker.js', import.meta.url), {
        type: 'module',
      });
    }
    if (label === 'css' || label === 'scss' || label === 'less') {
      return new Worker(new URL('monaco-editor/language/css/css.worker.js', import.meta.url), {
        type: 'module',
      });
    }
    if (label === 'html' || label === 'handlebars' || label === 'razor') {
      return new Worker(new URL('monaco-editor/language/html/html.worker.js', import.meta.url), {
        type: 'module',
      });
    }
    return new Worker(new URL('monaco-editor/editor/editor.worker.js', import.meta.url), {
      type: 'module',
    });
  },
};

loader.config({ monaco });

export { monaco };

function hexVar(name: string, fallback: string): string {
  // Normalise ALL colours: expand #rgb/#rgba, convert oklch/rgba, safe
  // fallback — Monaco rejects short hex ("Illegal value for token color").
  return themeColorHex(name, fallback);
}

/** Monaco theme built from the parametric --editor-* variables. */
export function useMonacoTheme(): string {
  const resolvedTheme = useAppStore((state) => state.resolvedTheme);
  const themeVars = useSetting<unknown>('appearance.themeVars');
  // biome-ignore lint/correctness/useExhaustiveDependencies: themeVars re-applies theme from CSS vars
  useEffect(() => {
    const dark = resolvedTheme === 'dark';
    try {
      monaco.editor.defineTheme('dockflow', {
        base: dark ? 'vs-dark' : 'vs',
        inherit: true,
        rules: [],
        colors: {
          'editor.background': hexVar('--editor-background', dark ? '#1e1e1e' : '#ffffff'),
          'editor.foreground': hexVar('--editor-foreground', dark ? '#d4d4d4' : '#000000'),
          'editor.lineHighlightBackground': hexVar('--editor-line-highlight', '#ffffff0a'),
          'editor.selectionBackground': hexVar('--editor-selection', '#264f78'),
          'editorCursor.foreground': hexVar('--editor-cursor', '#aeafad'),
          'editorLineNumber.foreground': hexVar('--editor-line-number', '#858585'),
          'editorLineNumber.activeForeground': hexVar('--editor-line-number-active', '#c6c6c6'),
          'editorIndentGuide.background1': hexVar('--editor-indent-guide', '#404040'),
          'editorWidget.background': hexVar('--editor-widget-background', '#252526'),
          'editorWidget.border': hexVar('--editor-widget-border', '#454545'),
        },
      });
      monaco.editor.setTheme('dockflow');
    } catch (error) {
      // A bad theme variable must never crash a panel; keep the base theme.
      console.warn('Dockflow Monaco theme failed, keeping base theme', error);
      try {
        monaco.editor.setTheme(dark ? 'vs-dark' : 'vs');
      } catch {
        // Nothing sensible left to do.
      }
    }
  }, [resolvedTheme, themeVars]);
  return 'dockflow';
}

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
