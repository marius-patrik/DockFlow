import {
  readClipboardText,
  registerClipboardProvider,
  writeClipboardText,
} from '@dockflow/lib/clipboard';
import { parseThemeVarNumber } from '@dockflow/lib/parse-theme-var-number';
import { getSettingsValues, subscribeSettings, useSetting } from '@dockflow/lib/settings';
import { useResolvedTheme } from '@dockflow/lib/shell-host/use-resolved-theme';
import { useZenMode } from '@dockflow/lib/shell-host/use-zen-mode';
import { computedThemeVar } from '@dockflow/lib/theme';
import { buildMonacoTheme } from '@dockflow/plugin-code/functions/build-monaco-theme';
import { resolveEditorSettingsOptions } from '@dockflow/plugin-code/functions/editor-options/resolve-editor-settings-options';
import { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';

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
