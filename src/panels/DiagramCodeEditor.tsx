import Editor from '@monaco-editor/react';
import { Skeleton } from '@/components/ui/skeleton';
import { registerMermaidLanguage } from '@/lib/mermaid-lang';
import { registerMonacoClipboard, useMonacoTheme } from '@/lib/monaco';

/**
 * Monaco half of the Diagram panel, in its own module so FlowPanel can
 * dynamic-import it: `@/lib/monaco` statically pulls in all of
 * monaco-editor, which must not block the panel shell from opening.
 * The diagram syntax itself is still Mermaid.
 */
export function DiagramCodeEditor({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const monacoTheme = useMonacoTheme();
  return (
    <Editor
      language="mermaid"
      theme={monacoTheme}
      value={value}
      beforeMount={registerMermaidLanguage}
      onChange={(next) => onChange(next ?? '')}
      onMount={(editor) => {
        const dispose = registerMonacoClipboard(editor);
        editor.onDidDispose(dispose);
      }}
      loading={
        <div className="flex h-full flex-col gap-2 p-3" role="status" aria-label="Loading editor…">
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-4 w-3/5" />
        </div>
      }
      options={{
        minimap: { enabled: false },
        fontSize: 13,
        wordWrap: 'on',
        scrollBeyondLastLine: false,
      }}
    />
  );
}
