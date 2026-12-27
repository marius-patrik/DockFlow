import Editor from '@monaco-editor/react';
import { ExpandIcon, LoaderCircleIcon } from 'lucide-animated';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HoverAnimatedIcon } from '@/components/pdf/animated-icon';
import { Button } from '@/components/ui/button';
import { monaco, registerMonacoClipboard, useMonacoTheme } from '@/lib/monaco';
import { useSetting } from '@/lib/settings';

/**
 * Monaco source editor for Typst / LaTeX / Markdown modes. Typst gets a
 * live PDF preview (server compile via the typst binary, debounced;
 * the @myriaddreamin/typst.ts WASM compiler is the documented fallback
 * if the binary is unavailable — not bundled into the hot path because
 * it ships a multi-MB WASM + font set). Basic Monarch tokenisers are
 * registered for typst/latex since Monaco has neither built in.
 */

export interface SourceApi {
  revealLine: (line: number) => void;
  findNext: (query: string) => boolean;
  focus: () => void;
}

let languagesRegistered = false;
function registerLanguages() {
  if (languagesRegistered) return;
  languagesRegistered = true;
  if (!monaco.languages.getLanguages().some((lang) => lang.id === 'typst')) {
    monaco.languages.register({ id: 'typst', extensions: ['.typ'] });
    monaco.languages.setMonarchTokensProvider('typst', {
      tokenizer: {
        root: [
          [/\/\/.*$/, 'comment'],
          [/^=+\s.*$/, 'keyword'],
          [/#[a-zA-Z][\w-]*/, 'type'],
          [/\*[^*]+\*/, 'strong'],
          [/_[^_]+_/, 'emphasis'],
          [/`[^`]*`/, 'string'],
          [/"([^"\\]|\\.)*"/, 'string'],
          [/\$[^$]*\$/, 'number'],
          [/^\s*[-+]\s/, 'keyword'],
        ],
      },
    });
  }
  if (!monaco.languages.getLanguages().some((lang) => lang.id === 'latex')) {
    monaco.languages.register({ id: 'latex', extensions: ['.tex'] });
    monaco.languages.setMonarchTokensProvider('latex', {
      tokenizer: {
        root: [
          [/%.*$/, 'comment'],
          [/\\[a-zA-Z@]+\*?/, 'keyword'],
          [/\$[^$]*\$/, 'number'],
          [/\{|\}/, 'delimiter'],
        ],
      },
    });
  }
}

interface Props {
  mode: 'typst' | 'latex' | 'markdown';
  value: string;
  path: string;
  onChange: (value: string) => void;
  onReady: (api: SourceApi | null) => void;
  /** Typst only: compile full source (preamble included by caller). */
  compileTypst?: (source: string) => Promise<Uint8Array>;
}

type MonacoEditor = Parameters<NonNullable<React.ComponentProps<typeof Editor>['onMount']>>[0];

export function SourceEditor({ mode, value, path, onChange, onReady, compileTypst }: Props) {
  const { t } = useTranslation();
  const monacoTheme = useMonacoTheme();
  const fontSize = useSetting<number>('editor.fontSize');
  const wordWrap = useSetting<boolean>('editor.wordWrap');
  const editorRef = useRef<MonacoEditor | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [compileError, setCompileError] = useState<string | null>(null);
  const [compiling, setCompiling] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(true);
  const compileToken = useRef(0);
  const compileRef = useRef(compileTypst);
  compileRef.current = compileTypst;

  useEffect(() => {
    registerLanguages();
  }, []);

  const compile = useCallback(async (source: string) => {
    const run = compileRef.current;
    if (!run) return;
    const token = ++compileToken.current;
    setCompiling(true);
    try {
      const pdf = await run(source);
      if (token !== compileToken.current) return;
      setCompileError(null);
      setPreviewUrl((previous) => {
        if (previous) URL.revokeObjectURL(previous);
        return URL.createObjectURL(new Blob([new Uint8Array(pdf)], { type: 'application/pdf' }));
      });
    } catch (error) {
      if (token !== compileToken.current) return;
      setCompileError(error instanceof Error ? error.message : String(error));
    } finally {
      if (token === compileToken.current) setCompiling(false);
    }
  }, []);

  // Debounced live preview for Typst.
  useEffect(() => {
    if (mode !== 'typst' || !previewOpen) return;
    const timer = setTimeout(() => void compile(value), 800);
    return () => clearTimeout(timer);
  }, [mode, value, previewOpen, compile]);

  const previewUrlRef = useRef<string | null>(null);
  previewUrlRef.current = previewUrl;
  useEffect(
    () => () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    },
    [],
  );

  const language = mode === 'markdown' ? 'markdown' : mode;

  return (
    <div className="flex min-h-0 flex-1">
      <div className={mode === 'typst' && previewOpen ? 'w-1/2 min-w-0' : 'min-w-0 flex-1'}>
        <Editor
          path={path}
          language={language}
          theme={monacoTheme}
          value={value}
          onChange={(next) => onChange(next ?? '')}
          onMount={(editor) => {
            editorRef.current = editor;
            const dispose = registerMonacoClipboard(editor);
            editor.onDidDispose(dispose);
            onReady({
              revealLine: (line) => {
                editor.revealLineInCenter(line);
                editor.setPosition({ lineNumber: line, column: 1 });
                editor.focus();
              },
              findNext: (query) => {
                const model = editor.getModel();
                if (!model || !query) return false;
                const position = editor.getPosition();
                const matches = model.findMatches(query, false, false, false, null, false);
                if (matches.length === 0) return false;
                const next =
                  matches.find(
                    (match) =>
                      position &&
                      (match.range.startLineNumber > position.lineNumber ||
                        (match.range.startLineNumber === position.lineNumber &&
                          match.range.startColumn > position.column)),
                  ) ?? matches[0];
                editor.setSelection(next.range);
                editor.revealRangeInCenter(next.range);
                editor.focus();
                return true;
              },
              focus: () => editor.focus(),
            });
          }}
          options={{
            minimap: { enabled: false },
            fontSize: typeof fontSize === 'number' ? fontSize : 13,
            wordWrap: wordWrap === false ? 'off' : 'on',
            automaticLayout: true,
            scrollBeyondLastLine: false,
          }}
        />
      </div>
      {mode === 'typst' ? (
        previewOpen ? (
          <div className="flex w-1/2 min-w-0 flex-col border-l border-border bg-muted/40">
            <div className="flex h-9 shrink-0 items-center gap-2 border-b border-border bg-(--shell-background) px-2 text-xs text-(--shell-foreground)">
              <span className="font-medium">{t('document.preview', 'PDF preview')}</span>
              {compiling ? (
                <span className="flex items-center gap-1 text-muted-foreground">
                  <HoverAnimatedIcon icon={LoaderCircleIcon} size={13} className="animate-spin" />
                  {t('document.compiling', 'Compiling…')}
                </span>
              ) : null}
              <span className="flex-1" />
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-xs"
                onClick={() => void compile(value)}
              >
                {t('document.recompile', 'Recompile')}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-xs"
                onClick={() => setPreviewOpen(false)}
              >
                {t('document.hidePreview', 'Hide')}
              </Button>
            </div>
            {compileError ? (
              <pre className="max-h-40 shrink-0 overflow-auto whitespace-pre-wrap border-b border-destructive/40 bg-destructive/10 p-3 font-mono text-[11px] text-destructive">
                {compileError}
              </pre>
            ) : null}
            {previewUrl ? (
              <iframe
                title={t('document.preview', 'PDF preview')}
                src={previewUrl}
                className="min-h-0 flex-1 border-0"
              />
            ) : (
              <div className="grid flex-1 place-items-center p-6 text-center text-sm text-muted-foreground">
                {compileError
                  ? t('document.compileFailed', 'Typst compile failed — see diagnostics above.')
                  : t('document.compiling', 'Compiling…')}
              </div>
            )}
          </div>
        ) : (
          <div className="flex shrink-0 flex-col border-l border-border bg-(--shell-background)">
            <Button
              size="sm"
              variant="ghost"
              className="m-1 h-7 px-2 text-xs"
              onClick={() => setPreviewOpen(true)}
            >
              <HoverAnimatedIcon icon={ExpandIcon} size={14} />
              {t('document.showPreview', 'Preview')}
            </Button>
          </div>
        )
      ) : null}
    </div>
  );
}
