import Editor from '@monaco-editor/react';
import { useTranslation } from 'react-i18next';
import { Skeleton } from '@/components/ui/skeleton';
import { registerMonacoClipboard } from '@/lib/register-monaco-clipboard';
import { useMonacoOptions } from '@/lib/use-monaco-options';
import { useMonacoTheme } from '@/lib/use-monaco-theme';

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
  revealLine,
}: {
  value: string;
  language: string;
  readOnly?: boolean;
  onChange?: (value: string) => void;
  /** 1-based line to centre + select on mount / when it changes. */
  revealLine?: number | null;
}) {
  const { t } = useTranslation();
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
        if (revealLine && revealLine > 0) {
          editor.revealLineInCenter(revealLine);
          editor.setSelection({
            startLineNumber: revealLine,
            startColumn: 1,
            endLineNumber: revealLine,
            endColumn: 1,
          });
        }
      }}
      loading={
        <div
          className="flex h-full flex-col gap-2 p-3"
          role="status"
          aria-label={t('repository.detailPage.loadingEditor')}
        >
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-4 w-3/5" />
        </div>
      }
      options={monacoOptions}
    />
  );
}
