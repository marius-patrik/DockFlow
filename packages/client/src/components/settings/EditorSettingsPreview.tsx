import { useTranslation } from 'react-i18next';
import { editorPreviewModel } from '@dockflow/plugin-code/functions/editor-options/editor-preview-model';
import type { SettingsValues } from '@/lib/settings';

/**
 * Live editor-settings preview (UX §20 Code editor): sample code rendered
 * with the resolved editor options, updating as fields change above it —
 * tab size/spaces, wrap, minimap, line numbers, whitespace, guides,
 * ligatures and cursor style are all visible before opening a file.
 */
export function EditorSettingsPreview({ values }: { values: SettingsValues }) {
  const { t } = useTranslation();
  const model = editorPreviewModel(values as Record<string, unknown>);
  const gutter = (index: number) =>
    model.lineNumbers === 'off'
      ? ''
      : model.lineNumbers === 'relative'
        ? String(Math.abs(index - 1))
        : model.lineNumbers === 'interval'
          ? index % 5 === 0
            ? String(index + 1)
            : ''
          : String(index + 1);
  const minimap = model.minimap ? (
    <div aria-hidden className="w-10 shrink-0 space-y-1 overflow-hidden pt-1 opacity-50">
      {model.lines.map((line, index) => (
        <div
          key={line}
          className="h-1 rounded-sm bg-muted-foreground/60"
          style={{ width: `${Math.min(100, 20 + line.length)}%` }}
        />
      ))}
    </div>
  ) : null;
  return (
    <figure className="min-w-0 rounded-md border border-border bg-background">
      <figcaption className="border-b border-border px-3 py-1.5 text-xs font-medium text-muted-foreground">
        {t('panelUx.editorPreview.title', { defaultValue: 'Editor preview' })}
      </figcaption>
      <div
        role="img"
        aria-label={t('panelUx.editorPreview.label', {
          defaultValue: 'Sample code rendered with the current editor settings',
        })}
        className="flex gap-3 overflow-hidden px-3 py-2 text-sm"
        style={{
          fontFamily: model.fontFamily,
          fontVariantLigatures: model.fontLigatures ? 'normal' : 'none',
          lineHeight: model.lineHeight,
        }}
      >
        {model.minimapSide === 'left' ? minimap : null}
        <pre
          className={`min-w-0 flex-1 ${model.wordWrap ? 'whitespace-pre-wrap break-all' : 'overflow-x-auto whitespace-pre'}`}
        >
          {model.lines.map((line, index) => (
            <div key={line} className="flex gap-3">
              {model.lineNumbers !== 'off' ? (
                <span
                  aria-hidden
                  className="w-5 shrink-0 text-end text-muted-foreground tabular-nums"
                >
                  {gutter(index)}
                </span>
              ) : null}
              <code
                className={
                  model.guides && line.startsWith(' ') ? 'border-s border-border ps-0' : undefined
                }
              >
                {model.renderWhitespace ? line.replace(/ /g, '·') : line}
                {index === 1 ? (
                  <span
                    aria-hidden
                    className={
                      model.cursorStyle.includes('block')
                        ? 'bg-foreground/70 text-background'
                        : model.cursorStyle.includes('underline')
                          ? 'border-b-2 border-foreground'
                          : 'border-s-2 border-foreground'
                    }
                  >
                    {' '}
                  </span>
                ) : null}
              </code>
            </div>
          ))}
        </pre>
        {model.minimapSide === 'right' ? minimap : null}
      </div>
    </figure>
  );
}
