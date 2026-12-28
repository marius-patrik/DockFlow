import Editor from '@monaco-editor/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save, SaveAll } from 'lucide-react';
import { type RefObject, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FilePenLine, FileText, FolderOpen, Lock, Redo, Undo } from '@/components/AnimatedIcon';
import { EditorBreadcrumbs } from '@/components/EditorBreadcrumbs';
import { buildEditorStatusItems } from '@/components/editor-status-items';
import { FormErrorSummary, focusFormField, RequiredMark } from '@/components/FormErrorSummary';
import { isUnauthorized, PanelError, PanelLoading, SignInRequired } from '@/components/PanelStates';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import { registerEditorActions } from '@/lib/editor-actions';
import {
  type CursorState,
  type EditorEncoding,
  formatCursor,
  parseLanguageOverrides,
  resolveEditorLanguage,
} from '@/lib/editor-status';
import { collectFormErrors } from '@/lib/form-errors/collect-form-errors';
import { formatBlameDecoration } from '@/lib/git-blame/format-blame-decoration';
import { closePanelById, editorPanelId, openFileInEditor } from '@/lib/layout';
import { ensureLspClient, lspServerForLanguage, workspaceFileUri } from '@/lib/lsp-client';
import { registerMonacoClipboard, useMonacoOptions, useMonacoTheme } from '@/lib/monaco';
import { fileSearchSuggestions, focusOmnibar, useOmnibarContribution } from '@/lib/omnibar';
import {
  consumePendingReveal,
  REVEAL_LINE_EVENT,
  type RevealLineRequest,
  scanSymbols,
} from '@/lib/outline';
import { getSettingsValues, useSetting } from '@/lib/settings';
import { parseCodeSnippets, SNIPPETS_PATH } from '@/lib/snippets/parse-code-snippets';
import {
  registerSnippetCompletions,
  setUserSnippets,
} from '@/lib/snippets/register-snippet-completions';
import { useToolbarContributions } from '@/lib/toolbar';
import { useTRPC, useTRPCClient } from '@/lib/trpc';
import {
  applyFileSaveOptions,
  resolveFileSaveOptions,
} from '@/lib/workbench-options/apply-file-save-options';
import { associatedLanguage as associatedLanguageGlob } from '@/lib/workbench-options/associated-language';
import {
  hotExitEnabled,
  hotExitRestore,
  hotExitStorageKey,
  serializeHotExitDraft,
} from '@/lib/workbench-options/hot-exit-draft';
import {
  associatedLanguage,
  parseFileAssociations as parseFileAssociationsText,
} from '@/lib/workbench-options/match-file-associations';
import { parseFileAssociations } from '@/lib/workbench-options/parse-file-associations';
import { resolveFilesEncoding } from '@/lib/workbench-options/resolve-files-encoding';
import { findMatchRanges } from '@/lib/workspace-search/find-match-ranges';
import { useAppStore } from '@/store/app-store';

type RevealableEditor = {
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

type MountedEditor = Parameters<NonNullable<React.ComponentProps<typeof Editor>['onMount']>>[0];

/**
 * Publish this editor on the editor-action bus under its panel id, so
 * shell commands run Monaco actions (VS Code ids) on the active
 * editor. Unknown action ids decline instead of swallowing the key.
 */
function publishEditorActions(editor: MountedEditor, panelId: string) {
  const dispose = registerEditorActions(panelId, (actionId) => {
    const action = editor.getAction(actionId);
    if (!action) return false;
    editor.focus();
    void action.run();
    return true;
  });
  editor.onDidDispose(dispose);
}

/**
 * User snippets (`.vscode/dockflow.code-snippets`): refresh the
 * completion-provider cache from the files API; absent file = none.
 */
function useUserSnippets(enabled: boolean) {
  const trpc = useTRPC();
  const snippets = useQuery({
    ...trpc.files.read.queryOptions({ path: SNIPPETS_PATH }),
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
function useEditorOmnibar(
  panelId: string,
  path: string | null,
  content: string,
  editorRef: RefObject<RevealableEditor | null>,
) {
  const { t } = useTranslation();
  const client = useTRPCClient();
  const openFile = useAppStore((state) => state.openFile);
  const recentFiles = useAppStore((state) => state.recentFiles);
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

function RealFileEditor({ path }: { path: string }) {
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
  const fileAssociations = parseFileAssociations(useSetting<unknown>('files.associations'));
  const minimap = useSetting<boolean>('editor.minimap');
  const detectIndentation = useSetting<boolean>('editor.detectIndentation') === true;
  const formatOnSave = useSetting<boolean>('editor.formatOnSave');
  const autoSave = useSetting<string>('files.autoSave');
  const autoSaveDelay = useSetting<number>('files.autoSaveDelay');
  // Encoding picker state: reopenEncoding re-reads the file decoded as
  // that encoding; saveEncoding converts on the next save.
  const [reopenEncoding, setReopenEncoding] = useState<EditorEncoding | null>(null);
  const [saveEncoding, setSaveEncoding] = useState<EditorEncoding | null>(null);
  const rulers = useSetting<string[]>('editor.rulers');
  const readonly = useAppStore((state) => state.readonlyFiles.includes(path));
  const breadcrumbsEnabled = useSetting<boolean>('breadcrumbs.enabled') === true;
  const defaultEncoding = resolveFilesEncoding(useSetting<unknown>('files.encoding'));
  const hotExit = hotExitEnabled(useSetting<unknown>('files.hotExit'));
  const blameEnabled = useSetting<boolean>('git.blame.editorDecoration.enabled') === true;
  const toggleReadonlyFile = useAppStore((state) => state.toggleReadonlyFile);
  const monacoOptions = useMonacoOptions({
    readOnly: readonly,
    tabSize: typeof tabSize === 'number' ? tabSize : 2,
    insertSpaces,
    detectIndentation,
    rulers: Array.isArray(rulers) ? rulers.map(Number) : [80],
  });
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: session, isPending: isSessionPending } = useSession();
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
    enabled: Boolean(session),
  });
  const fileEncoding = saveEncoding ?? file.data?.encoding ?? 'utf8';
  const editorLanguage = file.data
    ? resolveEditorLanguage(
        languageOverrides,
        path,
        (associatedLanguage(path, fileAssociations) ??
          associatedLanguageGlob(path, fileAssociations)) ??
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
  const workspaceRoot = lspServers.data?.servers[0]?.workspaceRoot;
  const lspActive = Boolean(lspServer && workspaceRoot && lspEnabled !== false);
  useEffect(() => {
    if (lspActive && lspServer) void ensureLspClient(lspServer, workspaceRoot);
  }, [lspActive, lspServer, workspaceRoot]);
  useUserSnippets(Boolean(session));
  const [draft, setDraft] = useState<string | null>(null);
  const [cursor, setCursor] = useState<CursorState>({ line: 1, column: 1, selected: 0 });
  const loadedPath = useRef<string | null>(null);

  // Reset the draft whenever a different file is opened.
  useEffect(() => {
    if (loadedPath.current !== path) {
      loadedPath.current = path;
      setDraft(null);
    }
  }, [path]);

  const content = draft ?? file.data?.content ?? '';
  const dirty =
    file.data !== undefined &&
    ((draft !== null && draft !== file.data.content) ||
      (saveEncoding !== null && saveEncoding !== file.data.encoding));

  // files.hotExit: restore a persisted dirty draft once per file, then
  // keep it updated while dirty and clear it when clean/saved.
  const hotExitRestoredFor = useRef<string | null>(null);
  useEffect(() => {
    if (!hotExit || !file.data || hotExitRestoredFor.current === path) return;
    hotExitRestoredFor.current = path;
    const restored = hotExitRestore(
      window.localStorage.getItem(hotExitStorageKey(path)),
      file.data.content,
    );
    if (restored !== null) setDraft(restored);
  }, [hotExit, file.data, path]);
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
        toast.add({ title: 'Saved', description: path });
        setSaveEncoding(null);
        await queryClient.invalidateQueries(trpc.files.read.queryFilter({ path }));
        await queryClient.invalidateQueries(trpc.git.status.queryFilter());
      },
      onError: (error) => toast.add({ title: 'Save failed', description: error.message }),
    }),
  );
  const saveRef = useRef(() => {});
  saveRef.current = () => {
    if (readonly || !dirty || save.isPending) return;
    if (formatOnSave && editorRef.current) {
      void editorRef.current
        .getAction('editor.action.formatDocument')
        ?.run()
        .then(() => {
          const formatted = applyFileSaveOptions(
            editorRef.current?.getValue() ?? content,
            resolveFileSaveOptions(getSettingsValues()),
          );
          setDraft(formatted);
          save.mutate({ path, content: formatted, encoding: fileEncoding });
        });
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
  const setDirtyFile = useAppStore((state) => state.setDirtyFile);
  useEffect(() => {
    setDirtyFile(path, dirty);
  }, [path, dirty, setDirtyFile]);
  useEffect(() => () => setDirtyFile(path, false), [path, setDirtyFile]);

  // files.autoSave: afterDelay debounces dirty edits; onFocusChange
  // saves when focus leaves the editor; onWindowChange on window blur.
  // biome-ignore lint/correctness/useExhaustiveDependencies: content resets the afterDelay debounce on every edit
  useEffect(() => {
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
  const blame = useQuery({
    ...trpc.git.blame.queryOptions({ path }),
    enabled: Boolean(session) && blameEnabled,
    staleTime: 30_000,
  });
  const blameDecorations = useRef<{ clear: () => void } | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: content re-anchors the decoration after edits
  useEffect(() => {
    const editor = editorRef.current;
    blameDecorations.current?.clear();
    blameDecorations.current = null;
    if (!blameEnabled || !editor || !blame.data) return;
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
  }, [blameEnabled, blame.data, cursor.line, content, i18n.language, t]);

  // Tools live in the toolbar: Save/Undo/Redo register as contributions
  // for this file's tab (and the legacy 'editor' panel serving it).
  useEditorOmnibar(editorPanelId(path), path, content, editorRef);

  useToolbarContributions(editorPanelId(path), {
    menus: {
      file: [
        {
          id: 'file.save',
          label: 'Save',
          icon: Save,
          shortcut: '⌘S',
          disabled: readonly || !dirty || save.isPending,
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
        label: dirty ? 'Save (unsaved changes)' : 'Save',
        icon: Save,
        shortcut: '⌘S',
        disabled: readonly || !dirty || save.isPending,
        onSelect: () => saveRef.current(),
      },
    ],
    context: [
      {
        id: 'file.save',
        label: 'Save file',
        icon: Save,
        shortcut: '⌘S',
        disabled: readonly || !dirty || save.isPending,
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
  if (file.isPending) return <PanelLoading label={`Loading ${path}…`} />;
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
      <div className="min-h-0 flex-1">
        <Editor
          path={lspActive && workspaceRoot ? workspaceFileUri(workspaceRoot, path) : path}
          language={editorLanguage}
          theme={monacoTheme}
          value={content}
          onChange={(value) => setDraft(value ?? '')}
          onMount={(editor, monaco) => {
            editorRef.current = editor;
            registerSnippetCompletions(monaco);
            const dispose = registerMonacoClipboard(editor);
            editor.onDidDispose(dispose);
            publishEditorActions(editor, editorPanelId(path));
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
      </div>
    </div>
  );
}

const UNTITLED_KEY = 'dockflow-untitled';

/**
 * Code mode of the unified Document app: an empty untitled buffer,
 * immediately editable (draft kept in localStorage). Save / Save As
 * prompts for a path, writes via the files API, and opens a normal
 * editor:<path> file tab. Contributions register under the hosting
 * panel id (`document`, or legacy `editor` restored from old layouts).
 */
export function UntitledCodeEditor({ panelId = 'document' }: { panelId?: string }) {
  const { t } = useTranslation();
  const recentFiles = useAppStore((state) => state.recentFiles);
  const openFile = useAppStore((state) => state.openFile);
  const monacoTheme = useMonacoTheme();
  const tabSize = useSetting<number>('editor.tabSize');
  const minimap = useSetting<boolean>('editor.minimap');
  const monacoOptions = useMonacoOptions({
    tabSize: typeof tabSize === 'number' ? tabSize : 2,
  });
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: session, isPending: isSessionPending } = useSession();
  useUserSnippets(Boolean(session));
  const [content, setContent] = useState(() => {
    try {
      return localStorage.getItem(UNTITLED_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [saveAsOpen, setSaveAsOpen] = useState(false);
  const [saveAsPath, setSaveAsPath] = useState('untitled.txt');
  const [saveAsSubmitted, setSaveAsSubmitted] = useState(false);
  const saveAsErrors = saveAsSubmitted
    ? collectFormErrors([
        {
          fieldId: 'untitled-path',
          label: 'Project-relative path',
          message: saveAsPath.trim() ? null : t('formFieldRequired'),
        },
      ])
    : [];
  const editorRef = useRef<
    Parameters<NonNullable<React.ComponentProps<typeof Editor>['onMount']>>[0] | null
  >(null);

  const write = useMutation(
    trpc.files.write.mutationOptions({
      onSuccess: async (_data, variables) => {
        toast.add({ title: 'Saved', description: variables.path });
        try {
          localStorage.removeItem(UNTITLED_KEY);
        } catch {
          // ignore
        }
        setContent('');
        setSaveAsOpen(false);
        setSaveAsSubmitted(false);
        await queryClient.invalidateQueries(trpc.files.list.queryFilter());
        await queryClient.invalidateQueries(trpc.git.status.queryFilter());
        openFileInEditor(variables.path);
        // Legacy Code tab closes into the file tab; the Document app stays.
        if (panelId === 'editor') closePanelById(panelId);
      },
      onError: (error) => toast.add({ title: 'Save failed', description: error.message }),
    }),
  );

  const submitSaveAs = () => {
    setSaveAsSubmitted(true);
    if (!saveAsPath.trim()) {
      focusFormField('untitled-path');
      return;
    }
    write.mutate({ path: saveAsPath.trim(), content });
  };

  useEditorOmnibar(panelId, null, content, editorRef);

  useToolbarContributions(panelId, {
    menus: {
      file: [
        {
          id: 'file.save',
          label: 'Save As…',
          icon: Save,
          shortcut: '⌘S',
          separatorBefore: true,
          onSelect: () => setSaveAsOpen(true),
        },
        {
          id: 'file.save-as',
          label: 'Save As…',
          icon: SaveAll,
          onSelect: () => setSaveAsOpen(true),
        },
      ],
      edit: [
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
    },
    actions: [
      {
        id: 'file.save-as',
        label: 'Save As…',
        icon: SaveAll,
        shortcut: '⌘S',
        onSelect: () => setSaveAsOpen(true),
      },
    ],
    context: [
      {
        id: 'file.save-as',
        label: 'Save As…',
        icon: SaveAll,
        shortcut: '⌘S',
        onSelect: () => setSaveAsOpen(true),
      },
    ],
    status: [{ id: 'editor.file', label: content ? `${t('untitled')} •` : t('untitled') }],
  });

  if (isSessionPending) return <PanelLoading label="Loading editor…" />;
  if (!session) return <SignInRequired />;

  return (
    <div data-context="editor" className="relative flex h-full flex-col bg-background">
      <div className="min-h-0 flex-1">
        <Editor
          path="untitled"
          language="plaintext"
          theme={monacoTheme}
          value={content}
          onChange={(value) => {
            const next = value ?? '';
            setContent(next);
            try {
              localStorage.setItem(UNTITLED_KEY, next);
            } catch {
              // ignore
            }
          }}
          onMount={(editor, monaco) => {
            editorRef.current = editor;
            registerSnippetCompletions(monaco);
            const dispose = registerMonacoClipboard(editor);
            editor.onDidDispose(dispose);
            publishEditorActions(editor, 'editor');
            editor.focus();
          }}
          options={monacoOptions}
        />
      </div>
      {content === '' ? (
        // Empty state over the blank buffer (click-through outside the
        // card, so Monaco still takes clicks/focus; first keystroke
        // dismisses it). No in-panel header: filename lives here, in the
        // navigator select and in the status bar.
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
          <Empty className="pointer-events-auto w-full max-w-md">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <FilePenLine />
              </EmptyMedia>
              <EmptyTitle>{t('untitled')}</EmptyTitle>
              <EmptyDescription>{t('editorEmptyDescription')}</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button size="sm" onClick={() => focusOmnibar()}>
                  <FolderOpen /> {t('editorOpenFile')}
                </Button>
                <Button size="sm" variant="outline" onClick={() => editorRef.current?.focus()}>
                  <FilePenLine /> {t('editorStartTyping')}
                </Button>
              </div>
              {recentFiles.length > 0 ? (
                <div className="flex w-full flex-col gap-0.5">
                  <p className="pb-1 text-xs font-medium text-muted-foreground">
                    {t('recentFiles')}
                  </p>
                  {recentFiles.slice(0, 5).map((entry) => (
                    <button
                      key={entry}
                      type="button"
                      onClick={() => openFile(entry)}
                      className="flex h-7 w-full items-center gap-2 rounded-md px-2 text-left text-sm hover:bg-muted"
                    >
                      <FileText className="size-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1 truncate">{entry}</span>
                    </button>
                  ))}
                </div>
              ) : null}
            </EmptyContent>
          </Empty>
        </div>
      ) : null}
      <Dialog
        open={saveAsOpen}
        onOpenChange={(open) => {
          setSaveAsOpen(open);
          if (!open) setSaveAsSubmitted(false);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Save untitled file as</DialogTitle>
          </DialogHeader>
          <div className="grid gap-1.5">
            <FormErrorSummary errors={saveAsErrors} />
            <Label htmlFor="untitled-path">
              Project-relative path
              <RequiredMark />
            </Label>
            <Input
              id="untitled-path"
              value={saveAsPath}
              onChange={(event) => setSaveAsPath(event.target.value)}
              aria-required
              aria-invalid={saveAsErrors.length > 0 || undefined}
              aria-describedby={saveAsErrors.length > 0 ? 'untitled-path-error' : undefined}
              onKeyDown={(event) => {
                if (event.key === 'Enter') submitSaveAs();
              }}
            />
            {saveAsErrors[0] ? (
              <p id="untitled-path-error" className="text-xs text-destructive">
                {saveAsErrors[0].message}
              </p>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setSaveAsOpen(false)}>
              Cancel
            </Button>
            <Button disabled={write.isPending} onClick={submitSaveAs}>
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Per-file editor panel (id editor:<path>, path arrives via Dockview params). */
export function EditorFilePanel(props: { params: { path: string } }) {
  return <RealFileEditor path={props.params.path} />;
}
import { associatedLanguage } from '@/lib/workbench-options/associated-language';
  const fileAssociations = parseFileAssociations(useSetting<unknown>('files.associations'));
  const wordWrap = useSetting<boolean>('editor.wordWrap');
  const minimap = useSetting<boolean>('editor.minimap');
        associatedLanguage(path, fileAssociations) ?? file.data.language,
/** Code panel: untitled buffer when no file tab is open. Legacy
 * `editor` panel id; the Document app hosts the same surface. */
export function EditorPanel() {
  return <UntitledCodeEditor panelId="editor" />;
  const blameEnabled = useSetting<boolean>('git.blameEditorDecorationEnabled') === true;
  // git.blameEditorDecorationEnabled: current-line blame annotation.
    const text = formatBlameDecoration(entry, Math.floor(Date.now() / 1000));
  }, [blameEnabled, blame.data, cursor.line, content]);
    minimap: { enabled: minimap === true },
    wordWrap: wordWrap === false ? 'off' : 'on',
      // files.encoding: non-UTF-8 default reads with that encoding
      // until the status-bar picker overrides it per file.
      ...((reopenEncoding ?? (defaultEncoding !== 'utf8' ? defaultEncoding : null))
        ? { encoding: reopenEncoding ?? defaultEncoding }
        : {}),
    minimap: { enabled: minimap === true },
    wordWrap: wordWrap === false ? 'off' : 'on',
            publishEditorActions(editor, panelId);
