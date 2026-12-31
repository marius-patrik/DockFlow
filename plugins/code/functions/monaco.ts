import { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';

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

export type MonacoEditorOptions = monaco.editor.IStandaloneEditorConstructionOptions &
  monaco.editor.IDiffEditorConstructionOptions;
export { registerMonacoClipboard } from '../../../packages/client/src/lib/register-monaco-clipboard';
export { useMonacoOptions } from '../../../packages/client/src/lib/use-monaco-options';
export { useMonacoTheme } from '../../../packages/client/src/lib/use-monaco-theme';
