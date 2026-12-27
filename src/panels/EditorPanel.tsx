import Editor, { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import { useState } from 'react';
import { Button } from '@/components/ui/button';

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

export function EditorPanel() {
  const [activeFile, setActiveFile] = useState<FileName>('app.ts');
  const [contents, setContents] = useState<Record<FileName, string>>({ ...files });

  return (
    <div className="flex h-full flex-col bg-background">
      <div className="flex gap-1 border-b border-border p-2">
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
          options={{
            minimap: { enabled: true },
            fontSize: 13,
            automaticLayout: true,
            scrollBeyondLastLine: false,
          }}
        />
      </div>
    </div>
  );
}
