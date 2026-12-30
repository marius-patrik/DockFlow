import {
  PASTE_MODES,
  type PasteMode,
  type SlideClipboardPayload,
} from '@dockflow/plugin-slide/functions/slide-clipboard';
import type { SlideDeck } from '@dockflow/plugin-slide/functions/slide-model';
import { pasteModeLabel } from '@/components/slide/SlideClipboardPane';
import { Button } from '@/components/ui/button';

export interface SlidePanelBannersProps {
  recovery: SlideDeck | null;
  onRestoreRecovery: () => void;
  onDiscardRecovery: () => void;
  pasteOptions: SlideClipboardPayload | null;
  onPasteOption: (mode: PasteMode) => void;
  onDismissPasteOptions: () => void;
  final: boolean;
}

/** AutoRecover offer, paste-options bar and mark-as-final notice (slices 4-5). */
export function SlidePanelBanners(props: SlidePanelBannersProps) {
  const {
    recovery,
    onRestoreRecovery,
    onDiscardRecovery,
    pasteOptions,
    onPasteOption,
    onDismissPasteOptions,
    final,
  } = props;
  return (
    <>
      {recovery && (
        <div className="flex items-center gap-2 rounded-md border bg-background px-3 py-2 text-sm">
          <span className="flex-1">AutoRecover found a newer unsaved version.</span>
          <Button
            variant="plain"
            size="none"
            type="button"
            className="rounded border px-2 py-1"
            onClick={onRestoreRecovery}
          >
            Restore
          </Button>
          <Button
            variant="plain"
            size="none"
            type="button"
            className="rounded border px-2 py-1"
            onClick={onDiscardRecovery}
          >
            Discard
          </Button>
        </div>
      )}
      {pasteOptions && (
        <div className="flex flex-wrap items-center gap-1 rounded-md border bg-background px-3 py-2 text-xs">
          <span className="me-1 text-muted-foreground">Paste options:</span>
          {PASTE_MODES.map((mode) => (
            <Button
              variant="plain"
              size="none"
              key={mode}
              type="button"
              className="rounded border px-2 py-0.5"
              onClick={() => onPasteOption(mode)}
            >
              {pasteModeLabel(mode)}
            </Button>
          ))}
          <Button
            variant="plain"
            size="none"
            type="button"
            className="ms-auto rounded border px-2 py-0.5"
            onClick={onDismissPasteOptions}
          >
            Dismiss
          </Button>
        </div>
      )}
      {final && (
        <div className="rounded-md border bg-background px-3 py-2 text-sm">
          Marked as final — this presentation is read-only.
        </div>
      )}
    </>
  );
}
