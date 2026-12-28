import { useEffect } from 'react';
import { selectAllShapeIds } from '@/lib/slide-editing';
import { stepFontSize } from '@/lib/slide-font';
import type { Slide, SlideDeck, SlideShape } from '@/lib/slide-model';
import { duplicateShape, duplicateSlide } from '@/lib/slide-operations';
import { shiftListLevels } from '@/lib/slide-paragraph';

export interface SlideKeybindingsParams {
  deck: SlideDeck;
  slide: Slide;
  slideIndex: number;
  selected: SlideShape | null;
  presenting: boolean;
  blankScreen: 'black' | 'white' | null;
  editingId: string | null;
  visibleIndexes: number[];
  save: () => Promise<void>;
  startPresent: (fromBeginning: boolean) => void;
  presentAdvance: (direction: 1 | -1) => void;
  setBlankScreen: (value: 'black' | 'white' | null) => void;
  setPresenting: (value: boolean) => void;
  setSlideIndex: (index: number) => void;
  setPresentStep: (step: number) => void;
  setSelectedId: (id: string | null) => void;
  undo: () => void;
  redo: () => void;
  addSlide: () => void;
  mutate: (next: SlideDeck, recordHistory?: boolean) => void;
  mutateSlide: (fn: (s: Slide) => Slide) => void;
  mutateShape: (id: string, patch: Partial<SlideShape>) => void;
  sorter: boolean;
  painterArmed: boolean;
  clearPainter: () => void;
  copySelection: () => void;
  cutSelection: () => void;
  pasteFromHistory: () => void;
  hasClipboardHistory: boolean;
  repeatLast: () => void;
  canRedo: boolean;
  setSelectedIds: (ids: string[]) => void;
  setSelectedSlides: (indexes: number[]) => void;
}

/** Keyboard shortcuts for the Slide panel, including present-mode keys. */
export function useSlideKeybindings(params: SlideKeybindingsParams) {
  const {
    deck,
    slide,
    slideIndex,
    selected,
    presenting,
    blankScreen,
    editingId,
    visibleIndexes,
    save,
    startPresent,
    presentAdvance,
    setBlankScreen,
    setPresenting,
    setSlideIndex,
    setPresentStep,
    setSelectedId,
    undo,
    redo,
    addSlide,
    mutate,
    mutateSlide,
    mutateShape,
    sorter,
    painterArmed,
    clearPainter,
    copySelection,
    cutSelection,
    pasteFromHistory,
    hasClipboardHistory,
    repeatLast,
    canRedo,
    setSelectedIds,
    setSelectedSlides,
  } = params;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void save();
        return;
      }
      if (e.key === 'F5') {
        e.preventDefault();
        startPresent(!e.shiftKey);
        return;
      }
      if (presenting) {
        if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key))
          presentAdvance(1);
        else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) presentAdvance(-1);
        else if (e.key === 'Home') {
          setSlideIndex(visibleIndexes[0]);
          setPresentStep(0);
        } else if (e.key === 'End') {
          setSlideIndex(visibleIndexes[visibleIndexes.length - 1]);
          setPresentStep(99);
        } else if (e.key.toLowerCase() === 'b')
          setBlankScreen(blankScreen === 'black' ? null : 'black');
        else if (e.key.toLowerCase() === 'w')
          setBlankScreen(blankScreen === 'white' ? null : 'white');
        else if (e.key === 'Escape') {
          setPresenting(false);
          setBlankScreen(null);
        }
        return;
      }
      if ((e.metaKey || e.ctrlKey) && ['f', 'h'].includes(e.key.toLowerCase())) {
        e.preventDefault();
        document
          .getElementById(e.key.toLowerCase() === 'f' ? 'slide-find-input' : 'slide-replace-input')
          ?.focus();
        return;
      }
      if (e.key === 'F4') {
        e.preventDefault();
        repeatLast();
        return;
      }
      if (typing || editingId) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a') {
        // Context-aware Select All: shapes, or slides in the sorter.
        e.preventDefault();
        if (sorter) setSelectedSlides(deck.slides.map((_, i) => i));
        else {
          const ids = selectAllShapeIds(slide);
          setSelectedIds(ids);
          setSelectedId(ids[ids.length - 1] ?? null);
        }
        return;
      }
      if (e.key === 'Escape' && painterArmed) {
        clearPainter();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        copySelection();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'x') {
        e.preventDefault();
        cutSelection();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'v') {
        // The paste event handles system-clipboard payloads; this covers
        // the in-app history when no paste event payload arrives.
        if (hasClipboardHistory) {
          e.preventDefault();
          pasteFromHistory();
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        // Ctrl+Y redoes, or repeats the last action when nothing to redo.
        if (canRedo) redo();
        else repeatLast();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        addSlide();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        if (selected) {
          const copy = duplicateShape(selected);
          mutateSlide((s) => ({ ...s, shapes: [...s.shapes, copy] }));
          setSelectedId(copy.id);
        } else {
          mutate({
            ...deck,
            slides: [
              ...deck.slides.slice(0, slideIndex + 1),
              duplicateSlide(slide),
              ...deck.slides.slice(slideIndex + 1),
            ],
          });
          setSlideIndex(slideIndex + 1);
        }
      } else if (
        selected &&
        (e.metaKey || e.ctrlKey) &&
        ['b', 'i', 'u'].includes(e.key.toLowerCase())
      ) {
        e.preventDefault();
        const key = e.key.toLowerCase();
        mutateShape(
          selected.id,
          key === 'b'
            ? { bold: !selected.bold }
            : key === 'i'
              ? { italic: !selected.italic }
              : { underline: !selected.underline },
        );
      } else if (selected && (e.metaKey || e.ctrlKey) && (e.key === ']' || e.key === '[')) {
        e.preventDefault();
        mutateShape(selected.id, {
          fontSize: stepFontSize(selected.fontSize, e.key === ']' ? 1 : -1),
        });
      } else if (
        selected &&
        (e.metaKey || e.ctrlKey) &&
        ['l', 'e', 'r', 'j'].includes(e.key.toLowerCase())
      ) {
        // Paragraph alignment Ctrl+L/E/R/J (slice 7, §2.4).
        e.preventDefault();
        const align = { l: 'left', e: 'center', r: 'right', j: 'justify' }[
          e.key.toLowerCase()
        ] as SlideShape['align'];
        mutateShape(selected.id, { align });
      } else if (
        selected &&
        e.altKey &&
        e.shiftKey &&
        (e.key === 'ArrowRight' || e.key === 'ArrowLeft')
      ) {
        // Multilevel list promote/demote (slice 7, §2.4).
        e.preventDefault();
        const all = selected.text.split('\n').map((_, i) => i);
        mutateShape(selected.id, {
          listLevels: shiftListLevels(selected, all, e.key === 'ArrowRight' ? 1 : -1),
        });
      } else if (selected && (e.key === 'Delete' || e.key === 'Backspace')) {
        mutateSlide((s) => ({ ...s, shapes: s.shapes.filter((sh) => sh.id !== selected.id) }));
        setSelectedId(null);
      } else if (selected && e.key.startsWith('Arrow')) {
        e.preventDefault();
        const step = e.shiftKey ? 0.5 : 0.05;
        mutateShape(selected.id, {
          x: selected.x + (e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0),
          y: selected.y + (e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0),
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    save,
    presenting,
    presentAdvance,
    visibleIndexes,
    blankScreen,
    editingId,
    selected,
    undo,
    redo,
    addSlide,
    mutateSlide,
    mutateShape,
    deck,
    slide,
    slideIndex,
    mutate,
    startPresent,
    setBlankScreen,
    setPresenting,
    setSlideIndex,
    setPresentStep,
    setSelectedId,
    sorter,
    painterArmed,
    clearPainter,
    copySelection,
    cutSelection,
    pasteFromHistory,
    hasClipboardHistory,
    repeatLast,
    canRedo,
    setSelectedIds,
    setSelectedSlides,
  ]);
}
