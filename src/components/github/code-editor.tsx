import Editor from '@monaco-editor/react';
import { Skeleton } from '@/components/ui/skeleton';
import { registerMonacoClipboard, useMonacoOptions, useMonacoTheme } from '@/lib/monaco';

/**
 * Monaco half of the GitHub file view, in its own module so code.tsx
 * can dynamic-import it: `@/lib/monaco` statically pulls in all of
 * monaco-editor, which must not block the Repository panel opening.
 * Read-only by default (syntax highlighting + line numbers); the edit
 * dialog passes readOnly={false}.
 */
export function GitHubCodeEditor({
  value,
  language,
  readOnly = true,
  onChange,
}: {
  value: string;
  language: string;
  readOnly?: boolean;
  onChange?: (value: string) => void;
}) {
  const monacoTheme = useMonacoTheme();
  const monacoOptions = useMonacoOptions({
    readOnly,
    lineNumbers: 'on',
    minimap: { enabled: false },
    wordWrap: 'off',
    renderLineHighlight: 'line',
  });
  return (
    <Editor
      language={language}
      theme={monacoTheme}
      value={value}
      onChange={(next) => onChange?.(next ?? '')}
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
      options={monacoOptions}
    />
  );
}
