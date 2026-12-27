import Editor from '@monaco-editor/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { isUnauthorized, PanelError, SignInRequired } from '@/components/PanelStates';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import { FileTypeIcon } from '@/lib/file-icons';
import { monaco } from '@/lib/monaco';
import { useTRPC } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';

const files = {
  'app.ts': `// Dockflow — Monaco editor panel
import { create } from 'zustand';

interface State {
  count: number;
  increment: () => void;
}

export const useStore = create<State>()((set) => ({
  count: 0,
  increment: () => set((state) => ({ count: state.count + 1 })),
}));
`,
  'schema.ts': `import { pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

export const notes = pgTable('notes', {
  id: serial('id').primaryKey(),
  body: text('body').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
`,
  'router.ts': `import { initTRPC } from '@trpc/server';
import { z } from 'zod';

const t = initTRPC.create();

export const appRouter = t.router({
  health: t.procedure.query(() => ({ ok: true })),
  notes: t.router({
    create: t.procedure
      .input(z.object({ body: z.string().min(1) }))
      .mutation(({ input }) => input),
  }),
});
`,
} as const;

type FileName = keyof typeof files;

const editorOptions = {
  minimap: { enabled: true },
  fontSize: 13,
  automaticLayout: true,
  scrollBeyondLastLine: false,
} as const;

function SampleEditor() {
  const [activeFile, setActiveFile] = useState<FileName>('app.ts');
  const [contents, setContents] = useState<Record<FileName, string>>({ ...files });

  return (
    <div className="flex h-full flex-col bg-background">
      <div className="flex items-center gap-1 border-b border-border p-2">
        {(Object.keys(files) as FileName[]).map((file) => (
          <Button
            key={file}
            size="sm"
            variant={file === activeFile ? 'default' : 'ghost'}
            onClick={() => setActiveFile(file)}
          >
            {file}
          </Button>
        ))}
        <span className="ml-auto text-xs text-muted-foreground">
          Sample files — open a real file from Files or ⌘K
        </span>
      </div>
      <div className="min-h-0 flex-1">
        <Editor
          path={activeFile}
          language="typescript"
          theme="vs-dark"
          value={contents[activeFile]}
          onChange={(value) =>
            setContents((current) => ({ ...current, [activeFile]: value ?? '' }))
          }
          options={editorOptions}
        />
      </div>
    </div>
  );
}

function RealFileEditor({ path }: { path: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const setSelectedFile = useAppStore((state) => state.setSelectedFile);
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
    <div className="flex h-full flex-col bg-background">
      <div className="flex items-center gap-2 border-b border-border px-2 py-1.5">
        <FileTypeIcon name={path.split('/').pop() ?? path} />
        <span className="truncate text-sm font-medium">{path}</span>
        {dirty ? <Badge variant="secondary">unsaved</Badge> : null}
        <div className="ml-auto flex items-center gap-1">
          <Button
            size="sm"
            variant={dirty ? 'default' : 'ghost'}
            disabled={!dirty || save.isPending}
            onClick={() => saveRef.current()}
          >
            <Save />
            {save.isPending ? 'Saving…' : 'Save'}
          </Button>
          <Button
            size="icon"
            variant="ghost"
            aria-label="Close file"
            onClick={() => setSelectedFile(null)}
          >
            <X />
          </Button>
        </div>
      </div>
      <div className="min-h-0 flex-1">
        <Editor
          path={path}
          language={file.data.language}
          theme="vs-dark"
          value={content}
          onChange={(value) => setDraft(value ?? '')}
          onMount={(editor) => {
            editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => saveRef.current());
          }}
          options={editorOptions}
        />
      </div>
    </div>
  );
}

export function EditorPanel() {
  const selectedFile = useAppStore((state) => state.selectedFile);
  return selectedFile ? <RealFileEditor path={selectedFile} /> : <SampleEditor />;
}
