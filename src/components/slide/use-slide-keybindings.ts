import { useEffect } from 'react';
import type { Slide, SlideDeck, SlideShape } from '@/lib/slide-model';
import { duplicateShape, duplicateSlide } from '@/lib/slide-operations';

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
      if (typing || editingId) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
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
  ]);
}
