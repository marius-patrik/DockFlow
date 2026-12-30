import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { Skeleton } from '@dockflow/lib/components/ui/skeleton';
import { registerMermaidLanguage } from '@dockflow/plugin-diagram/functions/mermaid-lang';
import Editor from '@monaco-editor/react';
import { useEffect, useState } from 'react';
import type { DiagramMonacoHost } from './diagram-host/diagram-host-types';
import { getDiagramHost } from './diagram-host/get-diagram-host';

function CodeEditorLoading() {
  return (
    <div className="flex h-full flex-col gap-2 p-3" role="status" aria-label="Loading editor…">
      <Skeleton className="h-4 w-2/3" />
      <Skeleton className="h-4 w-1/2" />
      <Skeleton className="h-4 w-3/5" />
    </div>
  );
}

function DiagramCodeEditorLoaded({
  value,
  onChange,
  monaco,
}: {
  value: string;
  onChange: (value: string) => void;
  monaco: DiagramMonacoHost;
}) {
  const monacoTheme = monaco.useMonacoTheme();
  const monacoOptions = monaco.useMonacoOptions({ wordWrap: 'on' });
  return (
    <Editor
      language="mermaid"
      theme={monacoTheme}
      value={value}
      beforeMount={registerMermaidLanguage}
      onChange={(next) => onChange(next ?? '')}
      onMount={(editor) => {
        const dispose = monaco.registerMonacoClipboard(editor);
        editor.onDidDispose(dispose);
      }}
      loading={<CodeEditorLoading />}
      options={monacoOptions}
    />
  );
}

/**
 * Monaco half of the Diagram panel, in its own module so FlowPanel can
 * dynamic-import it: the client's Monaco setup statically pulls in all of
 * monaco-editor, which must not block the panel shell from opening, so it
 * loads through the diagram host's lazy loader inside this chunk.
 * The diagram syntax itself is still Mermaid.
 */
export function DiagramCodeEditor({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const [monaco, setMonaco] = useState<DiagramMonacoHost | null>(null);
  useEffect(() => {
    let cancelled = false;
    fireAndForget(
      'load Monaco for diagram code editor',
      getDiagramHost()
        .loadMonaco()
        .then((loaded) => {
          if (!cancelled) setMonaco(loaded);
        }),
    );
    return () => {
      cancelled = true;
    };
  }, []);
  if (!monaco) return <CodeEditorLoading />;
  return <DiagramCodeEditorLoaded value={value} onChange={onChange} monaco={monaco} />;
}
