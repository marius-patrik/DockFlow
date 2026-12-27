import Editor from '@monaco-editor/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Redo2, Save, SaveAll, Undo2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { isUnauthorized, PanelError, SignInRequired } from '@/components/PanelStates';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import { closePanelById, editorPanelId, openFileInEditor } from '@/lib/layout';
import { useMonacoTheme } from '@/lib/monaco';
import { useSetting } from '@/lib/settings';
import { useToolbarContributions } from '@/lib/toolbar';
import { useTRPC } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';

function RealFileEditor({ path }: { path: string }) {
  const monacoTheme = useMonacoTheme();
  const tabSize = useSetting<number>('editor.tabSize');
  const wordWrap = useSetting<boolean>('editor.wordWrap');
  const minimap = useSetting<boolean>('editor.minimap');
  const editorFontSize = useSetting<number>('editor.fontSize');
  const formatOnSave = useSetting<boolean>('editor.formatOnSave');
  const rulers = useSetting<string[]>('editor.rulers');
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const file = useQuery({
    ...trpc.files.read.queryOptions({ path }),
    enabled: Boolean(session),
  });
  const [draft, setDraft] = useState<string | null>(null);
  const loadedPath = useRef<string | null>(null);

  // Reset the draft whenever a different file is opened.
  useEffect(() => {
    if (loadedPath.current !== path) {
      loadedPath.current = path;
      setDraft(null);
    }
  }, [path]);

  const content = draft ?? file.data?.content ?? '';
  const dirty = file.data !== undefined && draft !== null && draft !== file.data.content;

  const save = useMutation(
    trpc.files.write.mutationOptions({
      onSuccess: async () => {
        toast.add({ title: 'Saved', description: path });
        await queryClient.invalidateQueries(trpc.files.read.queryFilter({ path }));
        await queryClient.invalidateQueries(trpc.git.status.queryFilter());
      },
      onError: (error) => toast.add({ title: 'Save failed', description: error.message }),
    }),
  );
  const saveRef = useRef(() => {});
  saveRef.current = () => {
    if (!dirty || save.isPending) return;
    if (formatOnSave && editorRef.current) {
      void editorRef.current
        .getAction('editor.action.formatDocument')
        ?.run()
        .then(() => {
          const formatted = editorRef.current?.getValue() ?? content;
          setDraft(formatted);
          save.mutate({ path, content: formatted });
        });
      return;
    }
    save.mutate({ path, content });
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

  // Tools live in the toolbar: Save/Undo/Redo register as contributions
  // for this file's tab (and the legacy 'editor' panel serving it).
  useToolbarContributions(editorPanelId(path), {
    menus: {
      file: [
        {
          id: 'file.save',
          label: 'Save',
          icon: Save,
          shortcut: '⌘S',
          disabled: !dirty || save.isPending,
          separatorBefore: true,
          onSelect: () => saveRef.current(),
        },
      ],
      edit: [
        {
          id: 'edit.undo',
          label: 'Undo',
          icon: Undo2,
          shortcut: '⌘Z',
          onSelect: () => editorRef.current?.trigger('toolbar', 'undo', null),
        },
        {
          id: 'edit.redo',
          label: 'Redo',
          icon: Redo2,
          shortcut: '⇧⌘Z',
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
        disabled: !dirty || save.isPending,
        onSelect: () => saveRef.current(),
      },
    ],
    context: [
      {
        id: 'file.save',
        label: 'Save file',
        icon: Save,
        shortcut: '⌘S',
        disabled: !dirty || save.isPending,
        onSelect: () => saveRef.current(),
      },
      {
        id: 'edit.undo',
        label: 'Undo',
        icon: Undo2,
        shortcut: '⌘Z',
        onSelect: () => editorRef.current?.trigger('toolbar', 'undo', null),
      },
      {
        id: 'edit.redo',
        label: 'Redo',
        icon: Redo2,
        shortcut: '⇧⌘Z',
        onSelect: () => editorRef.current?.trigger('toolbar', 'redo', null),
      },
    ],
    status: [{ id: 'editor.file', label: dirty ? `${path} •` : path }],
  });

  if (!session || isUnauthorized(file.error)) return <SignInRequired />;
  if (file.isPending) {
    return (
      <div className="grid gap-2 p-4">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (file.isError) return <PanelError title={`Could not open ${path}`} error={file.error} />;

  return (
    <div data-context="editor" className="flex h-full flex-col bg-background">
      <div className="min-h-0 flex-1">
        <Editor
          path={path}
          language={file.data.language}
          theme={monacoTheme}
          value={content}
          onChange={(value) => setDraft(value ?? '')}
          onMount={(editor) => {
            editorRef.current = editor;
          }}
          options={{
            minimap: { enabled: minimap === true },
            fontSize: typeof editorFontSize === 'number' ? editorFontSize : 13,
            tabSize: typeof tabSize === 'number' ? tabSize : 2,
            wordWrap: wordWrap === false ? 'off' : 'on',
            rulers: Array.isArray(rulers) ? rulers.map(Number) : [80],
            automaticLayout: true,
            scrollBeyondLastLine: false,
          }}
        />
      </div>
    </div>
  );
}

const UNTITLED_KEY = 'dockflow-untitled';

/**
 * The Code panel with no file opened: an empty untitled buffer, immediately
 * editable (draft kept in localStorage). Save / Save As prompts for a path,
 * writes via the files API, and becomes a normal editor:<path> tab.
 * Opening Code again focuses this same panel (openPanel), never duplicates.
 */
function UntitledEditor() {
  const monacoTheme = useMonacoTheme();
  const tabSize = useSetting<number>('editor.tabSize');
  const wordWrap = useSetting<boolean>('editor.wordWrap');
  const minimap = useSetting<boolean>('editor.minimap');
  const editorFontSize = useSetting<number>('editor.fontSize');
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const [content, setContent] = useState(() => {
    try {
      return localStorage.getItem(UNTITLED_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [saveAsOpen, setSaveAsOpen] = useState(false);
  const [saveAsPath, setSaveAsPath] = useState('untitled.txt');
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
        await queryClient.invalidateQueries(trpc.files.list.queryFilter());
        await queryClient.invalidateQueries(trpc.git.status.queryFilter());
        openFileInEditor(variables.path);
        closePanelById('editor');
      },
      onError: (error) => toast.add({ title: 'Save failed', description: error.message }),
    }),
  );

  useToolbarContributions('editor', {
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
          icon: Undo2,
          shortcut: '⌘Z',
          onSelect: () => editorRef.current?.trigger('toolbar', 'undo', null),
        },
        {
          id: 'edit.redo',
          label: 'Redo',
          icon: Redo2,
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
    status: [{ id: 'editor.file', label: content ? 'Untitled •' : 'Untitled' }],
  });

  if (!session) return <SignInRequired />;

  return (
    <div data-context="editor" className="flex h-full flex-col bg-background">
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
          onMount={(editor) => {
            editorRef.current = editor;
            editor.focus();
          }}
          options={{
            minimap: { enabled: minimap === true },
            fontSize: typeof editorFontSize === 'number' ? editorFontSize : 13,
            tabSize: typeof tabSize === 'number' ? tabSize : 2,
            wordWrap: wordWrap === false ? 'off' : 'on',
            automaticLayout: true,
            scrollBeyondLastLine: false,
          }}
        />
      </div>
      <Dialog open={saveAsOpen} onOpenChange={setSaveAsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Save untitled file as</DialogTitle>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="untitled-path">Project-relative path</Label>
            <Input
              id="untitled-path"
              value={saveAsPath}
              onChange={(event) => setSaveAsPath(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && saveAsPath.trim()) {
                  write.mutate({ path: saveAsPath.trim(), content });
                }
              }}
            />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setSaveAsOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!saveAsPath.trim() || write.isPending}
              onClick={() => write.mutate({ path: saveAsPath.trim(), content })}
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Code panel: untitled buffer when no file tab is open. */
export function EditorPanel() {
  return <UntitledEditor />;
}

/** Per-file editor panel (id editor:<path>, path arrives via Dockview params). */
export function EditorFilePanel(props: { params: { path: string } }) {
  return <RealFileEditor path={props.params.path} />;
}
