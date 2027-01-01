/** Part 1 of 2 — split from ../EditorPanel.tsx; entry re-exports all parts. */

import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { FilePenLine, FileText, Lock, Redo, Undo } from '@dockflow/lib/components/AnimatedIcon';
import {
  isUnauthorized,
  PanelError,
  PanelLoading,
  SignInRequired,
} from '@dockflow/lib/components/PanelStates';
import { toast } from '@dockflow/lib/components/ui/toast';
import { consumePendingReveal } from '@dockflow/lib/consume-pending-reveal';
import {
  type CursorState,
  type EditorEncoding,
  parseLanguageOverrides,
  resolveEditorLanguage,
} from '@dockflow/lib/editor-status';
import { formatBlameDecoration } from '@dockflow/lib/git-blame/format-blame-decoration';
import { isBinaryFileName } from '@dockflow/lib/is-binary-file-name';
import { fileSearchSuggestions, useOmnibarContribution } from '@dockflow/lib/omnibar';
import { hideDiffOriginalScrollbar } from '@dockflow/lib/scroll/hide-diff-original-scrollbar';
import { getSettingsValues, updateSettingsValues, useSetting } from '@dockflow/lib/settings';
import { useToolbarContributions } from '@dockflow/lib/toolbar';
import {
  applyFileSaveOptions,
  resolveFileSaveOptions,
} from '@dockflow/lib/workbench-options/apply-file-save-options';
import { associatedLanguage as associatedLanguageGlob } from '@dockflow/lib/workbench-options/associated-language';
import {
  hotExitEnabled,
  hotExitRestore,
  hotExitStorageKey,
  legacyHotExitStorageKey,
  serializeHotExitDraft,
} from '@dockflow/lib/workbench-options/hot-exit-draft';
import {
  associatedLanguage,
  parseFileAssociations as parseFileAssociationsText,
} from '@dockflow/lib/workbench-options/match-file-associations';
import { parseFileAssociations } from '@dockflow/lib/workbench-options/parse-file-associations';
import { resolveFilesEncoding } from '@dockflow/lib/workbench-options/resolve-files-encoding';
import { resolveGitBlameEditorDecoration } from '@dockflow/lib/workbench-options/resolve-settings-batch5';
import { findMatchRanges } from '@dockflow/lib/workspace-search/find-match-ranges';
import { EditorBreadcrumbs } from '@dockflow/plugin-code/components/EditorBreadcrumbs';
import { EditorExternalChangeBanner } from '@dockflow/plugin-code/components/EditorExternalChangeBanner';
import { buildEditorStatusItems } from '@dockflow/plugin-code/components/editor-status-items';
import { externalChangeState } from '@dockflow/plugin-code/functions/editor/external-change-state';
import { registerEditorActions } from '@dockflow/plugin-code/functions/editor-actions';
import { editorScrollSync } from '@dockflow/plugin-code/functions/editor-scroll-sync/editor-scroll-sync';
import { registerFallbackDocumentSymbols } from '@dockflow/plugin-code/functions/editor-symbols/register-fallback-document-symbols';
import { formatCursor } from '@dockflow/plugin-code/functions/format-cursor';
import {
  ensureLspClient,
  lspServerForLanguage,
  workspaceFileUri,
} from '@dockflow/plugin-code/functions/lsp-client';
import { REVEAL_LINE_EVENT, type RevealLineRequest } from '@dockflow/plugin-code/functions/outline';
import { registerMonacoClipboard } from '@dockflow/plugin-code/functions/register-monaco-clipboard';
import { scanSymbols } from '@dockflow/plugin-code/functions/scan-symbols';
import {
  parseCodeSnippets,
  SNIPPETS_PATH,
} from '@dockflow/plugin-code/functions/snippets/parse-code-snippets';
import { registerSnippetCompletions } from '@dockflow/plugin-code/functions/snippets/register-snippet-completions';
import { setUserSnippets } from '@dockflow/plugin-code/functions/snippets/set-user-snippets';
import { useMonacoOptions } from '@dockflow/plugin-code/functions/use-monaco-options';
import { useMonacoTheme } from '@dockflow/plugin-code/functions/use-monaco-theme';
import Editor, { DiffEditor } from '@monaco-editor/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import { type RefObject, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { getCodeHost } from '../code-host/get-code-host';
export type RevealableEditor = {
  revealLineInCenter: (line: number) => void;
  setPosition: (position: { lineNumber: number; column: number }) => void;
  setSelection: (range: {
    startLineNumber: number;
    startColumn: number;
    endLineNumber: number;
    endColumn: number;
  }) => void;
  getModel: () => { getLineContent: (line: number) => string } | null;
  createDecorationsCollection: (
    decorations: Array<{
      range: {
        startLineNumber: number;
        startColumn: number;
        endLineNumber: number;
        endColumn: number;
      };
      options: { inlineClassName: string };
    }>,
  ) => { clear: () => void };
  focus: () => void;
};

export type MountedEditor = Parameters<
  NonNullable<React.ComponentProps<typeof Editor>['onMount']>
>[0];

/**
 * Publish this editor on the editor-action bus under its panel id, so
 * shell commands run Monaco actions (VS Code ids) on the active
 * editor. Unknown action ids decline instead of swallowing the key.
 */
export function publishEditorActions(editor: MountedEditor, panelId: string) {
  const dispose = registerEditorActions(panelId, (actionId) => {
    const action = editor.getAction(actionId);
    if (!action) return false;
    editor.focus();
    fireAndForget('run editor action from shell command', action.run());
    return true;
  });
  editor.onDidDispose(dispose);
}

/**
 * User snippets (`.vscode/dockflow.code-snippets`): refresh the
 * completion-provider cache from the files API; absent file = none.
 */
export function useUserSnippets(enabled: boolean) {
  const trpc = getCodeHost().useTrpc();
  const snippets = useQuery({
    ...trpc.files.readOptional.queryOptions({ path: SNIPPETS_PATH }),
    enabled,
    retry: false,
    staleTime: 30_000,
  });
  const content = snippets.data?.content;
  useEffect(() => {
    setUserSnippets(parseCodeSnippets(content ?? null));
  }, [content]);
}

/**
 * Omnibar for code surfaces (Document code mode + 'editor:<path>' per file):
 * file search plus the open file's symbol outline; selecting a symbol
 * reveals its line in Monaco.
 */
export function useEditorOmnibar(
  panelId: string,
  path: string | null,
  content: string,
  editorRef: RefObject<RevealableEditor | null>,
) {
  const { t } = useTranslation();
  const host = getCodeHost();
  const client = host.useClient();
  const openFile = host.useOpenFile();
  const recentFiles = host.useRecentFiles();
  const reveal = (line: number) => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.revealLineInCenter(line);
    editor.setPosition({ lineNumber: line, column: 1 });
    editor.focus();
  };
  // Sidebar Outline/Search line jumps: broadcast for a mounted editor,
  // parked pending request for one openFile() just created (Monaco may
  // mount a beat later, so retry briefly until the ref is set).
  const searchDecorations = useRef<{ clear: () => void } | null>(null);
  useEffect(() => {
    if (!path) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const revealWhenReady = (request: RevealLineRequest, attempts = 0) => {
      const editor = editorRef.current;
      if (editor) {
        editor.revealLineInCenter(request.line);
        // Search open (§10): select the first match on the line and
        // decorate every match there with the search theme vars; the
        // next reveal replaces the collection.
        const ranges = request.match
          ? findMatchRanges(
              editor.getModel()?.getLineContent(request.line) ?? '',
              request.match.query,
              request.match.options,
            )
          : [];
        searchDecorations.current?.clear();
        searchDecorations.current =
          ranges.length > 0
            ? editor.createDecorationsCollection(
                ranges.map((range) => ({
                  range: {
                    startLineNumber: request.line,
                    startColumn: range.startColumn,
                    endLineNumber: request.line,
                    endColumn: range.endColumn,
                  },
                  options: { inlineClassName: 'dockflow-search-match' },
                })),
              )
            : null;
        if (ranges[0]) {
          editor.setSelection({
            startLineNumber: request.line,
            startColumn: ranges[0].startColumn,
            endLineNumber: request.line,
            endColumn: ranges[0].endColumn,
          });
        } else {
          editor.setPosition({ lineNumber: request.line, column: 1 });
        }
        editor.focus();
      } else if (attempts < 20) {
        timers.push(setTimeout(() => revealWhenReady(request, attempts + 1), 100));
      }
    };
    const pending = consumePendingReveal(path);
    if (pending) revealWhenReady(pending);
    const onReveal = (event: Event) => {
      const detail = (event as CustomEvent<RevealLineRequest>).detail;
      if (detail?.path === path) {
        consumePendingReveal(path);
        revealWhenReady(detail);
      }
    };
    window.addEventListener(REVEAL_LINE_EVENT, onReveal);
    return () => {
      window.removeEventListener(REVEAL_LINE_EVENT, onReveal);
      for (const timer of timers) clearTimeout(timer);
    };
  }, [path, editorRef]);
  useOmnibarContribution(panelId, {
    placeholder: t('omnibar.editorPlaceholder', {
      defaultValue: 'Search files and symbols…',
    }),
    modeLabel: path ? (path.split('/').pop() ?? path) : t('untitled'),
    icon: FilePenLine,
    emptySuggestionsLabel: t('omnibar.noSuggestions', { defaultValue: 'No matches' }),
    suggestions: async (query) => {
      const needle = query.trim().toLowerCase();
      if (!needle) {
        return recentFiles
          .filter((entry) => entry !== path)
          .slice(0, 8)
          .map((entry) => ({
            id: `recent:${entry}`,
            label: entry,
            icon: FileText,
            value: entry,
            group: t('recentFiles'),
            onSelect: () => openFile(entry),
          }));
      }
      const symbolSuggestions = scanSymbols(content)
        .filter((symbol) => symbol.name.toLowerCase().includes(needle))
        .slice(0, 6)
        .map((symbol) => ({
          id: `symbol:${symbol.line}:${symbol.name}`,
          label: symbol.name,
          description: `${symbol.kind} · line ${symbol.line}`,
          icon: FilePenLine,
          group: path ? `Symbols in ${path.split('/').pop()}` : 'Symbols',
          onSelect: () => reveal(symbol.line),
        }));
      const fileSuggestions = await fileSearchSuggestions(client, query, openFile, 8, FileText);
      return [...symbolSuggestions, ...fileSuggestions];
    },
    onSubmit: async (value) => {
      const needle = value.trim().toLowerCase();
      if (!needle) return;
      const symbol = scanSymbols(content).find((entry) =>
        entry.name.toLowerCase().includes(needle),
      );
      if (symbol) {
        reveal(symbol.line);
        return;
      }
      const results = await fileSearchSuggestions(client, value, openFile, 1);
      results[0]?.onSelect?.();
    },
  });
}

export function RealFileEditor({ path }: { path: string }) {
  const { t, i18n } = useTranslation();
  const monacoTheme = useMonacoTheme();
  const tabSize = useSetting<number>('editor.tabSize');
  const insertSpaces = useSetting<boolean>('editor.insertSpaces') !== false;
  const languageOverrides = parseLanguageOverrides(useSetting<unknown>('editor.languageOverrides'));
  const fileAssociationsSetting = useSetting<unknown>('files.associations');
  // Both association syntaxes: `pattern=language` pairs and
  // `pattern: language` / JSON object; each parser drops the other's.
  const fileAssociations = [
    ...parseFileAssociations(fileAssociationsSetting),
    ...parseFileAssociationsText(fileAssociationsSetting),
  ];
  const detectIndentation = useSetting<boolean>('editor.detectIndentation') === true;
  const formatOnSave = useSetting<boolean>('editor.formatOnSave');
  const minimapEnabled = useSetting<boolean>('editor.minimap') === true;
  const wordWrapValue = useSetting<string>('editor.wordWrap');
  const wordWrapEnabled = wordWrapValue !== 'off';
  const autoSave = useSetting<string>('files.autoSave');
  const autoSaveDelay = useSetting<number>('files.autoSaveDelay');
  // Encoding picker state: reopenEncoding re-reads the file decoded as
  // that encoding; saveEncoding converts on the next save.
  const [reopenEncoding, setReopenEncoding] = useState<EditorEncoding | null>(null);
  const [saveEncoding, setSaveEncoding] = useState<EditorEncoding | null>(null);
  const rulers = useSetting<string[]>('editor.rulers');
  const readonly = getCodeHost().useReadonlyFile(path);
  const breadcrumbsEnabled = useSetting<boolean>('breadcrumbs.enabled') === true;
  const defaultEncoding = resolveFilesEncoding(useSetting<unknown>('files.encoding'));
  const hotExit = hotExitEnabled(useSetting<unknown>('files.hotExit'));
  const blameEnabled = resolveGitBlameEditorDecoration(
    useSetting<unknown>('git.blame.editorDecoration.enabled'),
  );
  const toggleReadonlyFile = getCodeHost().toggleReadonlyFile;
  const monacoOptions = useMonacoOptions({
    readOnly: readonly,
    tabSize: typeof tabSize === 'number' ? tabSize : 2,
    insertSpaces,
    detectIndentation,
    rulers: Array.isArray(rulers) ? rulers.map(Number) : [80],
  });
  const host = getCodeHost();
  const trpc = host.useTrpc();
  // Binary names route here until image/music/video path handoff
  // lands (file-types registry); files.read can only refuse them
  // with a 400, and the 5s poll below would repeat it per tab.
  const isBinary = isBinaryFileName(path);
  const queryClient = useQueryClient();
  const { data: session, isPending: isSessionPending } = host.useSession();
  useUserSnippets(Boolean(session));
  useUserSnippets(Boolean(session));
  const file = useQuery({
    ...trpc.files.read.queryOptions({
      path,
      // files.encoding: utf8 keeps server detection; anything else is
      // the default decoding until the picker reopens explicitly.
      ...(reopenEncoding
        ? { encoding: reopenEncoding }
        : defaultEncoding !== 'utf8'
          ? { encoding: defaultEncoding }
          : {}),
    }),
    enabled: Boolean(session) && !isBinary,
    refetchInterval: 5000,
  });
  const fileEncoding = saveEncoding ?? file.data?.encoding ?? 'utf8';
  const editorLanguage = file.data
    ? resolveEditorLanguage(
        languageOverrides,
        path,
        associatedLanguage(path, fileAssociations) ??
          associatedLanguageGlob(path, fileAssociations) ??
          file.data.language,
      )
    : 'plaintext';
  const lspEnabled = useSetting<boolean>('lsp.enabled');
  const lspServers = useQuery({
    ...trpc.lsp.servers.queryOptions(),
    enabled: Boolean(session) && lspEnabled !== false,
    staleTime: 30_000,
  });
  const lspServer = file.data ? lspServerForLanguage(editorLanguage) : null;
  const lspServerStatus = lspServers.data?.servers.find((server) => server.id === lspServer);
  const workspaceRoot = lspServerStatus?.workspaceRoot;
  // Unavailable servers (e.g. YAML not installed) must never reach
  // Monaco's LSP client: its initialize rejection is uncaught inside
  // Monaco. Built-in workers / plain editing remain the fallback;
  // Settings -> Language servers offers the managed install.
  const lspActive = Boolean(
    lspServer && workspaceRoot && lspEnabled !== false && lspServerStatus?.state !== 'unavailable',
  );
  useEffect(() => {
    if (lspActive && lspServer && workspaceRoot) void ensureLspClient(lspServer, workspaceRoot);
  }, [lspActive, lspServer, workspaceRoot]);
  useUserSnippets(Boolean(session));
  const [draft, setDraft] = useState<string | null>(null);
  const [cursor, setCursor] = useState<CursorState>({ line: 1, column: 1, selected: 0 });
  const loadedPath = useRef<string | null>(null);
  const [baseline, setBaseline] = useState<string | null>(null);
  const [comparing, setComparing] = useState(false);

  // Reset the draft and the external-change baseline whenever a
  // different file is opened.
  useEffect(() => {
    if (loadedPath.current !== path) {
      loadedPath.current = path;
      setDraft(null);
      setBaseline(null);
      setComparing(false);
    }
  }, [path]);

  const content = draft ?? file.data?.content ?? '';
  const dirty =
    file.data !== undefined &&
    ((draft !== null && draft !== file.data.content) ||
      (saveEncoding !== null && saveEncoding !== file.data.encoding));

  // External-change guard (TODO row 57): baseline is the disk content
  // last agreed with. Disk moving under a clean buffer reloads with a
  // toast; disk moving under a dirty buffer is a conflict — saving
  // (manual + autosave) pauses until reload / keep mine / compare.
  const changeState =
    file.data && baseline !== null
      ? externalChangeState({ baseline, disk: file.data.content, draft })
      : 'clean';
  const conflict = changeState === 'conflict';
  useEffect(() => {
    if (!file.data) return;
    if (baseline === null) {
      setBaseline(file.data.content);
    } else if (changeState === 'external') {
      setBaseline(file.data.content);
      setDraft(null);
      toast.add({ title: t('editorExternal.reloaded'), description: path });
    } else if (changeState === 'converged') {
      setBaseline(file.data.content);
      setDraft(null);
    }
  }, [file.data, baseline, changeState, path, t]);
  const resolveReload = () => {
    if (!file.data) return;
    setBaseline(file.data.content);
    setDraft(null);
    setComparing(false);
    window.localStorage.removeItem(hotExitStorageKey(path));
  };
  const resolveKeepMine = () => {
    if (!file.data) return;
    // Agree with the new disk content; the buffer stays dirty against
    // it, so the next save overwrites knowingly, never silently.
    setBaseline(file.data.content);
    setComparing(false);
  };

  // files.hotExit: restore a persisted dirty draft once per file, then
  // keep it updated while dirty and clear it when clean/saved.
  const hotExitRestoredFor = useRef<string | null>(null);
  useEffect(() => {
    if (!hotExit || !file.data || hotExitRestoredFor.current === path) return;
    hotExitRestoredFor.current = path;
    // Legacy unscoped drafts are removed unread (account-switch leak).
    window.localStorage.removeItem(legacyHotExitStorageKey(path));
    const restored = hotExitRestore(
      window.localStorage.getItem(hotExitStorageKey(path)),
      file.data.content,
    );
    if (restored !== null) {
      setDraft(restored);
      toast.add({ title: t('dataLoss.bufferRecovered'), description: path });
    }
  }, [hotExit, file.data, path, t]);
  useEffect(() => {
    if (!hotExit || !file.data || draft === null) return;
    if (draft === file.data.content) {
      window.localStorage.removeItem(hotExitStorageKey(path));
      return;
    }
    const serialized = serializeHotExitDraft(draft, Date.now());
    if (serialized) window.localStorage.setItem(hotExitStorageKey(path), serialized);
  }, [hotExit, file.data, draft, path]);

  const save = useMutation(
    trpc.files.write.mutationOptions({
      onSuccess: async () => {
        window.localStorage.removeItem(hotExitStorageKey(path));
        toast.successCopy({ done: t('panelStates.fileSaved'), detail: path });
        setSaveEncoding(null);
        await queryClient.invalidateQueries(trpc.files.read.queryFilter({ path }));
        await queryClient.invalidateQueries(trpc.git.status.queryFilter());
        await queryClient.invalidateQueries(trpc.git.blame.queryFilter({ path }));
      },
      onError: (error) => toast.add({ title: 'Save failed', description: error.message }),
    }),
  );
  const saveRef = useRef(() => {});
  saveRef.current = () => {
    if (readonly || !dirty || save.isPending || conflict) return;
    if (formatOnSave && editorRef.current) {
      fireAndForget(
        'format document before save',
        editorRef.current
          .getAction('editor.action.formatDocument')
          ?.run()
          .then(() => {
            const formatted = applyFileSaveOptions(
              editorRef.current?.getValue() ?? content,
              resolveFileSaveOptions(getSettingsValues()),
            );
            setDraft(formatted);
            save.mutate({ path, content: formatted, encoding: fileEncoding });
          }),
      );
      return;
    }
    const transformed = applyFileSaveOptions(content, resolveFileSaveOptions(getSettingsValues()));
    if (transformed !== content) setDraft(transformed);
    save.mutate({ path, content: transformed, encoding: fileEncoding });
  };
  const editorRef = useRef<
    Parameters<NonNullable<React.ComponentProps<typeof Editor>['onMount']>>[0] | null
  >(null);

  // Mirror dirty state to the store (tab dot + header Save button).
  const setDirtyFile = getCodeHost().setDirtyFile;
  useEffect(() => {
    setDirtyFile(path, dirty);
  }, [path, dirty, setDirtyFile]);
  useEffect(() => () => setDirtyFile(path, false), [path, setDirtyFile]);

  // files.autoSave: afterDelay debounces dirty edits; onFocusChange
  // saves when focus leaves the editor; onWindowChange on window blur.
  useEffect(() => {
    void [content]; // trigger only: content resets the afterDelay debounce on every edit
    if (!dirty || readonly) return;
    if (autoSave === 'afterDelay') {
      const delay =
        typeof autoSaveDelay === 'number' && Number.isFinite(autoSaveDelay)
          ? Math.min(Math.max(autoSaveDelay, 100), 60000)
          : 1000;
      const timer = setTimeout(() => saveRef.current(), delay);
      return () => clearTimeout(timer);
    }
    if (autoSave === 'onWindowChange') {
      const onBlur = () => saveRef.current();
      window.addEventListener('blur', onBlur);
      return () => window.removeEventListener('blur', onBlur);
    }
    if (autoSave === 'onFocusChange') {
      const editor = editorRef.current;
      const disposable = editor?.onDidBlurEditorText(() => saveRef.current());
      return () => disposable?.dispose();
    }
  }, [autoSave, autoSaveDelay, dirty, readonly, content]);

  // git.blame.editorDecoration.enabled: current-line blame annotation.
  // Server blame reads the saved file, so the decoration hides while
  // the buffer is dirty and the save handler invalidates the query.
  const blame = useQuery({
    ...trpc.git.blame.queryOptions({ path }),
    enabled: Boolean(session) && blameEnabled && !dirty,
    retry: false,
    staleTime: 30_000,
  });
  const blameDecorations = useRef<{ clear: () => void } | null>(null);
  useEffect(() => {
    void [content]; // trigger only: content re-anchors the decoration after edits
    const editor = editorRef.current;
    blameDecorations.current?.clear();
    blameDecorations.current = null;
    if (!blameEnabled || dirty || !editor || !blame.data) return;
    const entry = blame.data.lines.find((line) => line.line === cursor.line);
    const text = formatBlameDecoration(
      entry,
      Math.floor(Date.now() / 1000),
      i18n.language,
      t('editorBlameUncommitted'),
    );
    const model = editor.getModel();
    if (!text || !model || cursor.line > model.getLineCount()) return;
    const column = model.getLineMaxColumn(cursor.line);
    blameDecorations.current = editor.createDecorationsCollection([
      {
        range: {
          startLineNumber: cursor.line,
          startColumn: column,
          endLineNumber: cursor.line,
          endColumn: column,
        },
        options: {
          after: { content: `  ${text}`, inlineClassName: 'dockflow-git-blame' },
        },
      },
    ]);
  }, [blameEnabled, blame.data, cursor.line, content, dirty, i18n.language, t]);

  // Tools live in the toolbar: Save/Undo/Redo register as contributions
  // for this file's tab (and the legacy 'editor' panel serving it).
  useEditorOmnibar(getCodeHost().editorPanelId(path), path, content, editorRef);

  useToolbarContributions(getCodeHost().editorPanelId(path), {
    menus: {
      file: [
        {
          id: 'file.save',
          label: 'Save',
          icon: Save,
          shortcut: '⌘S',
          disabled: readonly || !dirty || save.isPending || conflict,
          separatorBefore: true,
          onSelect: () => saveRef.current(),
        },
        {
          id: 'editor.toggle-readonly',
          label: readonly ? 'Make writable' : 'Make readonly',
          icon: Lock,
          onSelect: () => {
            if (toggleReadonlyFile(path) === 'dirty') {
              toast.add({
                title: 'Save first',
                description: 'A file with unsaved changes cannot become readonly.',
              });
            }
          },
        },
      ],
      edit: [
        {
          id: 'edit.undo',
          label: 'Undo',
          icon: Undo,
          shortcut: '⌘Z',
          disabled: readonly,
          onSelect: () => editorRef.current?.trigger('toolbar', 'undo', null),
        },
        {
          id: 'edit.redo',
          label: 'Redo',
          icon: Redo,
          shortcut: '⇧⌘Z',
          disabled: readonly,
          onSelect: () => editorRef.current?.trigger('toolbar', 'redo', null),
        },
      ],
    },
    actions: [
      {
        id: 'file.save',
        label: conflict ? t('editorExternal.conflict') : dirty ? 'Save (unsaved changes)' : 'Save',
        icon: Save,
        shortcut: '⌘S',
        disabled: readonly || !dirty || save.isPending || conflict,
        onSelect: () => saveRef.current(),
      },
      {
        id: 'editor.find',
        label: 'Find',
        shortcut: '⌘F',
        onSelect: () => editorRef.current?.trigger('toolbar', 'actions.find', null),
      },
      {
        id: 'editor.find-replace',
        label: 'Find and replace',
        shortcut: '⌥⌘F',
        onSelect: () =>
          editorRef.current?.trigger('toolbar', 'editor.action.startFindReplaceAction', null),
      },
      {
        id: 'editor.goto-line',
        label: 'Go to line',
        shortcut: '⌃G',
        onSelect: () => editorRef.current?.trigger('toolbar', 'editor.action.gotoLine', null),
      },
      {
        id: 'editor.goto-symbol',
        label: 'Go to symbol',
        shortcut: '⇧⌘O',
        onSelect: () => editorRef.current?.trigger('toolbar', 'editor.action.quickOutline', null),
      },
      {
        id: 'editor.toggle-minimap',
        label: 'Minimap',
        checked: minimapEnabled,
        onSelect: () => updateSettingsValues({ 'editor.minimap': !minimapEnabled }),
      },
      {
        id: 'editor.toggle-word-wrap',
        label: 'Word wrap',
        shortcut: '⌥Z',
        checked: wordWrapEnabled,
        onSelect: () => updateSettingsValues({ 'editor.wordWrap': wordWrapEnabled ? 'off' : 'on' }),
      },
    ],
    context: [
      {
        id: 'file.save',
        label: 'Save file',
        icon: Save,
        shortcut: '⌘S',
        disabled: readonly || !dirty || save.isPending || conflict,
        onSelect: () => saveRef.current(),
      },
      {
        id: 'edit.undo',
        label: 'Undo',
        icon: Undo,
        shortcut: '⌘Z',
        onSelect: () => editorRef.current?.trigger('toolbar', 'undo', null),
      },
      {
        id: 'edit.redo',
        label: 'Redo',
        icon: Redo,
        shortcut: '⇧⌘Z',
        onSelect: () => editorRef.current?.trigger('toolbar', 'redo', null),
      },
    ],
    status: [
      ...(conflict
        ? [{ id: 'editor.conflict', label: t('editorExternal.conflict') }]
        : dirty
          ? [{ id: 'editor.unsaved', label: t('editorExternal.unsaved') }]
          : []),
      ...(readonly ? [{ id: 'editor.readonly', label: 'Readonly' }] : []),
      {
        id: 'editor.cursor',
        label: formatCursor(cursor),
        tooltip: 'Go to Line/Column',
        onSelect: () => editorRef.current?.trigger('statusbar', 'editor.action.gotoLine', null),
      },
      ...(file.data
        ? buildEditorStatusItems({
            path,
            content,
            readonly,
            tabSize: typeof tabSize === 'number' ? tabSize : 2,
            insertSpaces,
            fileEncoding,
            detectedLanguage: file.data.language,
            editorLanguage,
            languageOverrides,
            setDraft,
            setReopenEncoding,
            setSaveEncoding,
          })
        : []),
    ],
  });

  if (isSessionPending) return <PanelLoading label={`Loading ${path}…`} />;
  if (!session || isUnauthorized(file.error)) return <SignInRequired />;
  if (isBinary) {
    return (
      <div
        data-binary-file
        className="flex h-full items-center justify-center p-4 text-sm text-muted-foreground"
      >
        {t('editor.binaryFile', {
          defaultValue: 'Binary file — no text preview in the code editor.',
        })}
      </div>
    );
  }
  if (file.isPending)
    return (
      <PanelLoading
        label={`Loading ${path}…`}
        stage={`Reading ${path} from the workspace…`}
        onCancel={() =>
          void queryClient.cancelQueries({ queryKey: trpc.files.read.queryKey({ path }) })
        }
      />
    );
  if (file.isError) {
    return (
      <PanelError
        title={`Could not open ${path}`}
        error={file.error}
        onRetry={() => void file.refetch()}
      />
    );
  }

  return (
    <div data-context="editor" className="flex h-full flex-col bg-background">
      {breadcrumbsEnabled ? <EditorBreadcrumbs path={path} /> : null}
      {conflict ? (
        <EditorExternalChangeBanner
          path={path}
          comparing={comparing}
          onReload={resolveReload}
          onKeepMine={resolveKeepMine}
          onToggleCompare={() => setComparing((value) => !value)}
        />
      ) : null}
      <div className="min-h-0 flex-1">
        {conflict && comparing ? (
          <DiffEditor
            language={editorLanguage}
            theme={monacoTheme}
            original={file.data.content}
            modified={content}
            options={{ ...monacoOptions, readOnly: true, renderSideBySide: true }}
            onMount={hideDiffOriginalScrollbar}
            keepCurrentOriginalModel
            keepCurrentModifiedModel
          />
        ) : (
          <Editor
            path={lspActive && workspaceRoot ? workspaceFileUri(workspaceRoot, path) : path}
            language={editorLanguage}
            theme={monacoTheme}
            value={content}
            onChange={(value) => setDraft(value ?? '')}
            onMount={(editor, monaco) => {
              editorRef.current = editor;
              registerSnippetCompletions(monaco);
              registerFallbackDocumentSymbols(monaco);
              publishEditorActions(editor, getCodeHost().editorPanelId(path));
              const dispose = registerMonacoClipboard(editor);
              editor.onDidDispose(dispose);
              publishEditorActions(editor, getCodeHost().editorPanelId(path));
              // editor.splitSyncScroll: split editors of the same file
              // scroll together; the setting is read live so toggling
              // it applies without remounting.
              const scrollSync = editorScrollSync.register(path, (scrollTop) => {
                if (getSettingsValues()['editor.splitSyncScroll'] === true) {
                  editor.setScrollTop(scrollTop);
                }
              });
              const scrollSub = editor.onDidScrollChange((event) => {
                if (getSettingsValues()['editor.splitSyncScroll'] === true) {
                  scrollSync.publish(event.scrollTop);
                }
              });
              editor.onDidDispose(() => {
                scrollSub.dispose();
                scrollSync.dispose();
              });
              const cursorSub = editor.onDidChangeCursorSelection((event) => {
                const model = editor.getModel();
                setCursor({
                  line: event.selection.positionLineNumber,
                  column: event.selection.positionColumn,
                  selected: model ? model.getValueLengthInRange(event.selection) : 0,
                });
              });
              editor.onDidDispose(() => cursorSub.dispose());
            }}
            options={monacoOptions}
          />
        )}
      </div>
    </div>
  );
}

export const UNTITLED_KEY = 'dockflow-untitled';
