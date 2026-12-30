import { type MutableRefObject, useCallback, useEffect, useState } from 'react';
import { toast } from '@/components/ui/toast';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { reportCaughtError } from '@/lib/caught-error/report-caught-error';
import { deleteSlides } from '@/lib/delete-slides';
import { parseClipboardPayload } from '@/lib/parse-clipboard-payload';
import { pastePayload } from '@/lib/paste-payload';
import { pushClipboardHistory } from '@/lib/push-clipboard-history';
import { serializeClipboardPayload } from '@/lib/serialize-clipboard-payload';
import { shapesPayload } from '@/lib/shapes-payload';
import {
  PASTE_MODES,
  type PasteMode,
  type SlideClipboardPayload,
  type SlideFormatPaint,
} from '@/lib/slide-clipboard';
import { makeSlideShape, type SlideDeck, type SlideShape } from '@/lib/slide-model';
import { slidesPayload } from '@/lib/slides-payload';
import { smartPasteSpacing } from '@/lib/smart-paste-spacing';

export const SLIDE_PASTE_MODE_KEY = 'dockflow-slide-default-paste-mode';

export interface SlideClipboardParams {
  deckRef: MutableRefObject<SlideDeck>;
  slideIndex: number;
  selected: SlideShape | null;
  selectedId: string | null;
  selectedSlides: number[];
  presenting: boolean;
  editingId: string | null;
  mutate: (next: SlideDeck, recordHistory?: boolean) => void;
  mutateSlide: (fn: (s: SlideDeck['slides'][number]) => SlideDeck['slides'][number]) => void;
  mutateShape: (id: string, patch: Partial<SlideShape>) => void;
  setSlideIndex: (index: number) => void;
  setSelectedId: (id: string | null) => void;
  setSelectedSlides: (indexes: number[]) => void;
  addShape: (shape: SlideShape) => void;
}

/**
 * Clipboard + Format Painter state for the Slide panel (slice 5):
 * in-app history, Paste Special modes, cross-app text/HTML/image paste.
 */
export function useSlideClipboard(params: SlideClipboardParams) {
  const {
    deckRef,
    slideIndex,
    selected,
    selectedId,
    selectedSlides,
    presenting,
    editingId,
    mutate,
    mutateSlide,
    mutateShape,
    setSlideIndex,
    setSelectedId,
    setSelectedSlides,
    addShape,
  } = params;
  const [clipboardHistory, setClipboardHistory] = useState<SlideClipboardPayload[]>([]);
  const [clipboardOpen, setClipboardOpen] = useState(false);
  const [defaultPasteMode, setDefaultPasteModeState] = useState<PasteMode>(() => {
    const stored = readScopedMirror(SLIDE_PASTE_MODE_KEY);
    return PASTE_MODES.includes(stored as PasteMode) ? (stored as PasteMode) : 'keep-source';
  });
  const [painter, setPainter] = useState<{ paint: SlideFormatPaint; locked: boolean } | null>(null);
  const [pasteOptions, setPasteOptions] = useState<SlideClipboardPayload | null>(null);

  const setDefaultPasteMode = useCallback((mode: PasteMode) => {
    setDefaultPasteModeState(mode);
    writeScopedMirror(SLIDE_PASTE_MODE_KEY, mode);
  }, []);

  const copyPayload = useCallback((payload: SlideClipboardPayload) => {
    setClipboardHistory((history) => pushClipboardHistory(history, payload));
    void navigator.clipboard
      ?.writeText(serializeClipboardPayload(payload))
      .catch((error) => reportCaughtError('copy slide payload to system clipboard', error));
  }, []);
  const doPaste = useCallback(
    (payload: SlideClipboardPayload, mode: PasteMode = defaultPasteMode) => {
      const result = pastePayload(deckRef.current, slideIndex, payload, mode);
      mutate(result.deck);
      setSlideIndex(result.slideIndex);
      setSelectedId(result.selectedShapeId);
      setPasteOptions(payload);
    },
    [deckRef, defaultPasteMode, mutate, setSelectedId, setSlideIndex, slideIndex],
  );
  const copySelection = useCallback(() => {
    const current = deckRef.current;
    if (selected) copyPayload(shapesPayload([selected], current.theme));
    else {
      const indexes = selectedSlides.length > 0 ? selectedSlides : [slideIndex];
      copyPayload(
        slidesPayload(
          indexes.flatMap((i) => {
            const slide = current.slides[i];
            return slide ? [slide] : [];
          }),
          current.theme,
        ),
      );
    }
  }, [copyPayload, deckRef, selected, selectedSlides, slideIndex]);
  const cutSelection = useCallback(() => {
    copySelection();
    if (selected) {
      mutateSlide((sl) => ({ ...sl, shapes: sl.shapes.filter((sh) => sh.id !== selected.id) }));
      setSelectedId(null);
    } else if (deckRef.current.slides.length > 1) {
      const indexes = selectedSlides.length > 0 ? selectedSlides : [slideIndex];
      mutate(deleteSlides(deckRef.current, indexes));
      setSelectedSlides([]);
      setSlideIndex(Math.max(0, slideIndex - 1));
    }
  }, [
    copySelection,
    deckRef,
    mutate,
    mutateSlide,
    selected,
    selectedSlides,
    setSelectedId,
    setSelectedSlides,
    setSlideIndex,
    slideIndex,
  ]);
  const pasteFromHistory = useCallback(() => {
    const payload = clipboardHistory[0];
    if (payload) doPaste(payload);
    else toast.add({ title: 'Clipboard is empty — copy a shape or slide first' });
  }, [clipboardHistory, doPaste]);
  const pasteAll = useCallback(() => {
    let next = deckRef.current;
    let index = slideIndex;
    for (const payload of [...clipboardHistory].reverse()) {
      const result = pastePayload(next, index, payload, defaultPasteMode);
      next = result.deck;
      index = result.slideIndex;
    }
    mutate(next);
    setSlideIndex(index);
  }, [clipboardHistory, deckRef, defaultPasteMode, mutate, setSlideIndex, slideIndex]);

  // Cross-app paste: Dockflow payloads, plain/HTML text and images.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        presenting ||
        editingId ||
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement
      )
        return;
      const data = e.clipboardData;
      if (!data) return;
      const payload = parseClipboardPayload(data.getData('text/plain'));
      if (payload) {
        e.preventDefault();
        setClipboardHistory((history) => pushClipboardHistory(history, payload));
        doPaste(payload);
        return;
      }
      const image = [...data.files].find((f) => f.type.startsWith('image/'));
      if (image) {
        e.preventDefault();
        const reader = new FileReader();
        reader.onload = () =>
          addShape(
            makeSlideShape({
              kind: 'image',
              name: image.name || 'Pasted image',
              x: 4,
              y: 2,
              w: 5,
              h: 3.5,
              imageDataUrl: String(reader.result),
            }),
          );
        reader.readAsDataURL(image);
        return;
      }
      const html = data.getData('text/html');
      const text = data.getData('text/plain') || html.replace(/<[^>]+>/g, ' ').trim();
      if (text) {
        e.preventDefault();
        const current = deckRef.current.slides[slideIndex];
        const shape = current?.shapes.find((sh) => sh.id === selectedId);
        if (shape && shape.kind !== 'table' && shape.kind !== 'chart') {
          // Smart cut-and-paste spacing into the selected shape.
          mutateShape(shape.id, { text: smartPasteSpacing(shape.text, text, '') });
        } else {
          doPaste({ kind: 'text', text });
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [addShape, deckRef, presenting, editingId, doPaste, mutateShape, selectedId, slideIndex]);

  return {
    clipboardHistory,
    setClipboardHistory,
    clipboardOpen,
    setClipboardOpen,
    defaultPasteMode,
    setDefaultPasteMode,
    painter,
    setPainter,
    pasteOptions,
    setPasteOptions,
    copyPayload,
    doPaste,
    copySelection,
    cutSelection,
    pasteFromHistory,
    pasteAll,
  };
}
