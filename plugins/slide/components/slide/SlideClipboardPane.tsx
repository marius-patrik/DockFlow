import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { ClipboardPaste, Paintbrush, Scissors, Trash2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  clipboardPreview,
  PASTE_MODES,
  type PasteMode,
  type SlideClipboardPayload,
  serializeClipboardPayload,
} from '../../functions/slide-clipboard';

export const MODE_LABELS: Record<PasteMode, string> = {
  'keep-source': 'Keep source formatting',
  'destination-theme': 'Use destination theme',
  picture: 'Picture',
  'unformatted-text': 'Unformatted text',
};

export function pasteModeLabel(mode: PasteMode): string {
  return MODE_LABELS[mode];
}

/** Office Clipboard pane (slice 5): history, Paste All, Clear All,
 * default paste behaviour and Format Painter state. Content surface,
 * not a secondary toolbar. */
export function SlideClipboardPane({
  history,
  defaultMode,
  painterArmed,
  painterLocked,
  onPaste,
  onPasteAll,
  onClear,
  onRemove,
  onDefaultMode,
  onPainter,
  onClose,
}: {
  history: SlideClipboardPayload[];
  defaultMode: PasteMode;
  painterArmed: boolean;
  painterLocked: boolean;
  onPaste: (payload: SlideClipboardPayload, mode: PasteMode) => void;
  onPasteAll: () => void;
  onClear: () => void;
  onRemove: (index: number) => void;
  onDefaultMode: (mode: PasteMode) => void;
  onPainter: (lock: boolean) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <section
      aria-label="Clipboard"
      className="flex w-56 shrink-0 flex-col gap-2 overflow-y-auto border-e bg-background p-2"
    >
      <div className="flex items-center gap-1 text-sm font-medium">
        <ClipboardPaste className="h-4 w-4" /> {t('slide.clipboard')}
        <Button
          variant="ghost"
          size="icon-sm"
          type="button"
          className="ms-auto rounded p-1 hover:bg-accent"
          aria-label="Close clipboard pane"
          onClick={onClose}
        >
          <X className="h-4 w-4" />
        </Button>
      </div>
      <div className="flex gap-1">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className="flex-1 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-xs disabled:opacity-50"
          disabled={history.length === 0}
          onClick={onPasteAll}
        >
          {t('slide.pasteAll')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className="flex-1 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-xs disabled:opacity-50"
          disabled={history.length === 0}
          onClick={onClear}
        >
          {t('slide.clearAll')}
        </Button>
      </div>
      <label className="text-xs text-muted-foreground">
        {t('slide.defaultPaste')}
        <ChoiceSelect
          className="mt-1 w-full rounded-md border bg-transparent px-2 py-1 text-sm text-foreground"
          value={defaultMode}
          onValueChange={(e) => onDefaultMode(e as PasteMode)}
        >
          {PASTE_MODES.map((mode) => (
            <option key={mode} value={mode}>
              {pasteModeLabel(mode)}
            </option>
          ))}
        </ChoiceSelect>
      </label>
      <Button
        variant="secondary"
        size="sm"
        type="button"
        aria-pressed={painterArmed}
        data-highlight-active={painterArmed || undefined}
        className={`flex items-center gap-2 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm ${painterArmed ? 'border-[var(--ring)]' : ''}`}
        onClick={() => onPainter(false)}
        onDoubleClick={() => onPainter(true)}
      >
        <Paintbrush className="h-4 w-4" />
        {t('slide.formatPainter')}
        {painterLocked ? ' (locked)' : painterArmed ? ' (Esc cancels)' : ''}
      </Button>
      {history.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Copy or cut shapes, slides or text and they collect here.
        </p>
      ) : (
        history.map((payload, index) => (
          <div
            key={serializeClipboardPayload(payload).slice(0, 120)}
            className="rounded-md border p-2"
          >
            <div className="flex items-start gap-1 text-xs">
              {payload.kind === 'slides' ? (
                <Scissors className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              ) : (
                <ClipboardPaste className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              )}
              <span className="min-w-0 flex-1 break-words">{clipboardPreview(payload)}</span>
              <Button
                variant="ghost"
                size="default"
                type="button"
                className="rounded p-0.5 hover:bg-accent"
                aria-label="Remove clipboard item"
                onClick={() => onRemove(index)}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
            <div className="mt-1 flex flex-wrap gap-1">
              <Button
                variant="plain"
                size="none"
                type="button"
                className="rounded border px-1.5 py-0.5 text-xs"
                onClick={() => onPaste(payload, defaultMode)}
              >
                {t('slide.paste')}
              </Button>
              {PASTE_MODES.filter((mode) => mode !== defaultMode).map((mode) => (
                <Button
                  variant="plain"
                  size="none"
                  key={mode}
                  type="button"
                  className="rounded border px-1.5 py-0.5 text-xs"
                  onClick={() => onPaste(payload, mode)}
                >
                  {pasteModeLabel(mode)}
                </Button>
              ))}
            </div>
          </div>
        ))
      )}
    </section>
  );
}
