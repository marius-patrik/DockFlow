import { FormErrorSummary, focusFormField } from '@dockflow/lib/components/FormErrorSummary';
/** Part 2 of 2 — split from ../EditorPanel.tsx; entry re-exports all parts. */

import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  FilePenLine,
  FileText,
  FolderOpen,
  Redo,
  Undo,
} from '@dockflow/lib/components/AnimatedIcon';
import { RequiredMark } from '@dockflow/lib/components/FormErrorSummary';
import { PanelLoading, SignInRequired } from '@dockflow/lib/components/PanelStates';
import { Button } from '@dockflow/lib/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@dockflow/lib/components/ui/dialog';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@dockflow/lib/components/ui/empty';
import { Input } from '@dockflow/lib/components/ui/input';
import { Label } from '@dockflow/lib/components/ui/label';
import { toast } from '@dockflow/lib/components/ui/toast';
import { collectFormErrors } from '@dockflow/lib/form-errors/collect-form-errors';
import { focusOmnibar } from '@dockflow/lib/omnibar';
import { useSetting } from '@dockflow/lib/settings';
import { useToolbarContributions } from '@dockflow/lib/toolbar';
import { untitledStorageKey } from '@dockflow/lib/workbench-options/untitled-storage-key';
import {
  publishEditorActions,
  RealFileEditor,
  UNTITLED_KEY,
  useEditorOmnibar,
  useUserSnippets,
} from '@dockflow/plugin-code/components/EditorPanel/part-01';
import { registerFallbackDocumentSymbols } from '@dockflow/plugin-code/functions/editor-symbols/register-fallback-document-symbols';
import { registerMonacoClipboard } from '@dockflow/plugin-code/functions/register-monaco-clipboard';
import { registerSnippetCompletions } from '@dockflow/plugin-code/functions/snippets/register-snippet-completions';
import { useMonacoOptions } from '@dockflow/plugin-code/functions/use-monaco-options';
import { useMonacoTheme } from '@dockflow/plugin-code/functions/use-monaco-theme';
import Editor from '@monaco-editor/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Save, SaveAll } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { getCodeHost } from '../code-host/get-code-host';
/**
 * The Code app's untitled buffer: empty and immediately editable
 * (draft kept in localStorage). Save / Save As prompts for a path,
 * writes via the files API, and opens a normal editor:<path> file
 * tab. Contributions register under the hosting panel id (`code`, or
 * legacy `editor` restored from old layouts).
 */
export function UntitledCodeEditor({ panelId = 'code' }: { panelId?: string }) {
  const { t } = useTranslation();
  const host = getCodeHost();
  const recentFiles = host.useRecentFiles();
  const openFile = host.useOpenFile();
  const monacoTheme = useMonacoTheme();
  const tabSize = useSetting<number>('editor.tabSize');
  const monacoOptions = useMonacoOptions({
    tabSize: typeof tabSize === 'number' ? tabSize : 2,
  });
  const trpc = host.useTrpc();
  const queryClient = useQueryClient();
  const { data: session, isPending: isSessionPending } = host.useSession();
  useUserSnippets(Boolean(session));
  const [content, setContent] = useState(() => {
    try {
      // Legacy unscoped buffer removed unread (account-switch leak).
      localStorage.removeItem(UNTITLED_KEY);
      return localStorage.getItem(untitledStorageKey()) ?? '';
    } catch (error) {
      ignoreCaughtError(
        'read untitled editor buffer',
        error,
        'unavailable storage reads as an empty buffer',
      );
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
        toast.successCopy({ done: t('panelStates.fileSaved'), detail: variables.path });
        try {
          localStorage.removeItem(untitledStorageKey());
        } catch {
          // ignore
        }
        setContent('');
        setSaveAsOpen(false);
        setSaveAsSubmitted(false);
        await queryClient.invalidateQueries(trpc.files.list.queryFilter());
        await queryClient.invalidateQueries(trpc.git.status.queryFilter());
        getCodeHost().openFileInEditor(variables.path);
        // The Code app tab closes into the saved file tab.
        if (panelId === 'code' || panelId === 'editor') getCodeHost().closePanelById(panelId);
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
              localStorage.setItem(untitledStorageKey(), next);
            } catch {
              // ignore
            }
          }}
          onMount={(editor, monaco) => {
            editorRef.current = editor;
            registerSnippetCompletions(monaco);
            registerFallbackDocumentSymbols(monaco);
            publishEditorActions(editor, panelId);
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
                    <Button
                      variant="row"
                      size="sm"
                      key={entry}
                      type="button"
                      onClick={() => openFile(entry)}
                      data-list-row="sm"
                      className="flex w-full items-center rounded-md text-start text-sm hover:bg-muted"
                    >
                      <FileText className="size-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1 truncate">{entry}</span>
                    </Button>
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

/** Code app panel (`code`; legacy saved layouts restore it as
 * `editor`): untitled Monaco buffer when no file tab is open. */
export function EditorPanel(props: { api?: { id: string } }) {
  return <UntitledCodeEditor panelId={props.api?.id ?? 'code'} />;
}
