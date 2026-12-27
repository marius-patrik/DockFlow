import Editor from '@monaco-editor/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileCode2, FolderOpen, Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { isUnauthorized, PanelError, SignInRequired } from '@/components/PanelStates';
import { Button } from '@/components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import { openPanel } from '@/lib/layout';
import { monaco } from '@/lib/monaco';
import { useTRPC } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';

const editorOptions = {
  minimap: { enabled: true },
  fontSize: 13,
  automaticLayout: true,
  scrollBeyondLastLine: false,
} as const;

function NoFileOpen() {
  return (
    <Empty className="h-full">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <FileCode2 />
        </EmptyMedia>
        <EmptyTitle>No file open</EmptyTitle>
        <EmptyDescription>
          Open a file from the explorer, or search the project with the command palette.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <div className="flex flex-wrap justify-center gap-2">
          <Button onClick={() => openPanel('files')}>
            <FolderOpen />
            Open file explorer
          </Button>
          <Button
            variant="outline"
            onClick={() => window.dispatchEvent(new CustomEvent('dockflow:open-palette'))}
          >
            <Search />
            Search files
          </Button>
        </div>
      </EmptyContent>
    </Empty>
  );
}

function RealFileEditor({ path }: { path: string }) {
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
    if (dirty && !save.isPending) save.mutate({ path, content });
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

  // Titlebar/header/context-menu Save and Undo/Redo dispatch window events
  // targeted at a file path; only the matching editor instance reacts.
  useEffect(() => {
    const targeted = (event: Event) => {
      const detail = (event as CustomEvent<{ path?: string }>).detail;
      return !detail?.path || detail.path === path;
    };
    const onSave = (event: Event) => {
      if (targeted(event)) saveRef.current();
    };
    const onUndo = (event: Event) => {
      if (targeted(event)) editorRef.current?.trigger('titlebar', 'undo', null);
    };
    const onRedo = (event: Event) => {
      if (targeted(event)) editorRef.current?.trigger('titlebar', 'redo', null);
    };
    window.addEventListener('dockflow:save-file', onSave);
    window.addEventListener('dockflow:undo', onUndo);
    window.addEventListener('dockflow:redo', onRedo);
    return () => {
      window.removeEventListener('dockflow:save-file', onSave);
      window.removeEventListener('dockflow:undo', onUndo);
      window.removeEventListener('dockflow:redo', onRedo);
    };
  }, [path]);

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
          theme="vs-dark"
          value={content}
          onChange={(value) => setDraft(value ?? '')}
          onMount={(editor) => {
            editorRef.current = editor;
            editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => saveRef.current());
          }}
          options={editorOptions}
        />
      </div>
    </div>
  );
}

/** Legacy single 'editor' panel (old saved layouts): empty state / last file. */
export function EditorPanel() {
  const selectedFile = useAppStore((state) => state.selectedFile);
  const openFiles = useAppStore((state) => state.openFiles);
  if (selectedFile && !openFiles.includes(selectedFile)) {
    return <RealFileEditor path={selectedFile} />;
  }
  return <NoFileOpen />;
}

/** Per-file editor panel (id editor:<path>, path arrives via Dockview params). */
export function EditorFilePanel(props: { params: { path: string } }) {
  return <RealFileEditor path={props.params.path} />;
}
