import { selectAllShapeIds } from '@dockflow/lib/select-all-shape-ids';
import { createDeckFromTemplate } from '@dockflow/plugin-slide/functions/create-deck-from-template';
import { duplicateShape } from '@dockflow/plugin-slide/functions/duplicate-shape';
import { duplicateSlide } from '@dockflow/plugin-slide/functions/duplicate-slide';
import { groupMemberIds } from '@dockflow/plugin-slide/functions/group-member-ids';
import { isInk } from '@dockflow/plugin-slide/functions/is-ink';
import { jumpToSlideNumber } from '@dockflow/plugin-slide/functions/jump-to-slide-number';
import { makeGalleryShape } from '@dockflow/plugin-slide/functions/make-gallery-shape';
import { moveInk } from '@dockflow/plugin-slide/functions/move-ink';
import { resizeInk } from '@dockflow/plugin-slide/functions/resize-ink';
import { shouldOfferRecovery } from '@dockflow/plugin-slide/functions/should-offer-recovery';
import { showKeyAction } from '@dockflow/plugin-slide/functions/show-key-action';
/** Extracted from ../SlidePanel.tsx (ratchet split): slide editing, clipboard and canvas actions hook (part 2). Behavior preserved verbatim. */

import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { toast } from '@dockflow/lib/components/ui/toast';
import { paragraphAlignForKeyEvent } from '@dockflow/lib/paragraph-align-for-key-event';
import { useEffect } from 'react';
import { applyFormat } from '../../functions/slide-clipboard';

import { SLIDE_FONT_SIZE, stepFontSize } from '../../functions/slide-font';

import {
  blankDeck,
  makeSlideShape,
  type SlideShape,
  slideDeckSchema,
} from '../../functions/slide-model';

import { shiftListLevels } from '../../functions/slide-paragraph';

import { persistSlideDeck } from '../slide/persist-slide-deck';
import { useSlideClipboard } from '../slide/use-slide-clipboard';
import { useSlideContributions } from '../slide/use-slide-contributions';
import type { useSlidePanelCore } from './use-slide-panel-core';
import { RECOVERY_KEY } from './use-slide-panel-core';

export function useSlidePanel(core: ReturnType<typeof useSlidePanelCore>) {
  const {
    trpc,
    queryClient,
    deck,
    setDeck,
    setDeckId,
    setBaseUpdatedAt,
    slideIndex,
    setSlideIndex,
    selectedId,
    setSelectedId,
    setSelectedIds,
    editingId,
    dirty,
    setDirty,
    setRecovery,
    presenting,
    setPresentStep,
    blankScreen,
    setBlankScreen,
    setShowTool,
    setShowPaused,
    setPointerHidden,
    typedNumber,
    setTypedNumber,
    rehearsing,
    rehearseRef,
    sorter,
    setSorter,
    selectedSlides,
    setSelectedSlides,
    setHistoryVersion,
    repeatAction,
    showGrid,
    setShowGrid,
    canvasWidth,
    fileRef,
    historyRef,
    deckRef,
    dragRef,
    addShapeRef,
    list,
    exportPptx,
    importPptx,
    duplicateDeck,
    slide,
    selected,
    mutate,
    mutateSlide,
    mutateShape,
    undo,
    redo,
    repeatLast,
    save,
    addSlide,
    visibleIndexes,
    showSettings,
    endShow,
    presentAdvance,
    startPresent,
  } = core;
  const addShape = (shape: SlideShape) => {
    mutateSlide((s) => ({ ...s, shapes: [...s.shapes, shape] }));
    setSelectedId(shape.id);
  };
  addShapeRef.current = addShape;
  const insertKind = (kind: SlideShape['kind']) =>
    addShape(
      makeSlideShape({
        kind,
        name: kind,
        x: 4.5,
        y: 2.8,
        w: kind === 'text' ? 4.5 : 2.5,
        h: kind === 'text' ? 0.8 : kind === 'line' ? 0.05 : 1.6,
        text: kind === 'text' ? 'Text' : '',
        fontSize: SLIDE_FONT_SIZE.subtitle,
        color: deck.theme.text,
        fontFamily: deck.theme.bodyFont,
        fill: kind === 'text' || kind === 'line' ? 'transparent' : deck.theme.accent,
        lineColor: kind === 'line' ? deck.theme.accent : 'transparent',
      }),
    );

  const insertGalleryShape = (preset: string) => {
    const shape = makeGalleryShape(preset, deckRef.current.theme);
    addShape(shape);
    setSelectedIds([shape.id]);
  };
  const selectShapes = (ids: string[]) => {
    setSelectedIds(ids);
    setSelectedId(ids[ids.length - 1] ?? null);
  };

  const clipboard = useSlideClipboard({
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
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        fireAndForget('save slide deck', save());
        return;
      }
      if (e.key === 'F5') {
        e.preventDefault();
        startPresent(!e.shiftKey);
        return;
      }
      if (presenting) {
        if (/^[0-9]$/.test(e.key)) {
          setTypedNumber((v) => v + e.key);
          return;
        }
        if (e.key === 'Enter' && typedNumber) {
          const target = jumpToSlideNumber(deck, typedNumber);
          if (target !== null) {
            setSlideIndex(target);
            setPresentStep(0);
          }
          setTypedNumber('');
          return;
        }
        const action = showKeyAction(e.key, e.ctrlKey || e.metaKey);
        if (showSettings.type === 'kiosk' && action !== 'end') return;
        if (action === 'next') {
          if (rehearsing) {
            rehearseRef.current.timings[slideIndex] = Date.now() - rehearseRef.current.slideStarted;
            rehearseRef.current.slideStarted = Date.now();
          }
          presentAdvance(1);
        } else if (action === 'previous') presentAdvance(-1);
        else if (action === 'first') {
          setSlideIndex(visibleIndexes[0] ?? slideIndex);
          setPresentStep(0);
        } else if (action === 'last') {
          setSlideIndex(visibleIndexes[visibleIndexes.length - 1] ?? slideIndex);
          setPresentStep(99);
        } else if (action === 'black') setBlankScreen(blankScreen === 'black' ? null : 'black');
        else if (action === 'white') setBlankScreen(blankScreen === 'white' ? null : 'white');
        else if (action === 'pause') setShowPaused((v) => !v);
        else if (action === 'pen') setShowTool('pen');
        else if (action === 'arrow') setShowTool('arrow');
        else if (action === 'eraser') setShowTool('eraser');
        else if (action === 'hidePointer') setPointerHidden((v) => !v);
        else if (action === 'end') endShow();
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
      if (e.key === 'Escape' && clipboard.painter) {
        clipboard.setPainter(null);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        clipboard.copySelection();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'x') {
        e.preventDefault();
        clipboard.cutSelection();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'v') {
        // The paste event handles system-clipboard payloads; this covers
        // the in-app history when no paste event payload arrives.
        if (clipboard.clipboardHistory.length > 0) {
          e.preventDefault();
          clipboard.pasteFromHistory();
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        // Ctrl+Y redoes, or repeats the last action when nothing to redo.
        if (historyRef.current.future.length > 0) redo();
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
      } else if (selected && paragraphAlignForKeyEvent(e)) {
        // Paragraph alignment: Word Mod+L/E/R/J native, remapped
        // Mod+Alt+Shift+L/E/R/J on web (TODO 55, browser-reserved).
        e.preventDefault();
        mutateShape(selected.id, {
          align: paragraphAlignForKeyEvent(e) as SlideShape['align'],
        });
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
    clipboard,
    repeatLast,
    sorter,
    typedNumber,
    showSettings.type,
    rehearsing,
    endShow,
    setSelectedId,
    setSlideIndex,
    setTypedNumber,
    setShowTool,
    setShowPaused,
    setSelectedSlides,
    setPointerHidden,
    setSelectedIds,
    setBlankScreen,
    rehearseRef.current,
    setPresentStep,
    historyRef.current.future.length,
  ]);

  const doExport = async () => {
    const result = await exportPptx.mutateAsync({ deck });
    const bytes = Uint8Array.from(atob(result.dataBase64), (c) => c.charCodeAt(0));
    const url = URL.createObjectURL(
      new Blob([bytes], {
        type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = result.filename;
    a.click();
    URL.revokeObjectURL(url);
  };
  const doImport = async (file: File) => {
    const buffer = await file.arrayBuffer();
    let binary = '';
    const bytes = new Uint8Array(buffer);
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    const result = await importPptx.mutateAsync({
      filename: file.name,
      dataBase64: btoa(binary),
      save: true,
    });
    mutate(slideDeckSchema.parse(result.deck), false);
    historyRef.current = { past: [], future: [] };
    setDeckId(result.presentation?.id ?? null);
    setBaseUpdatedAt(result.presentation?.updatedAt);
    setSlideIndex(0);
    setDirty(false);
    toast.add({ title: `Imported ${result.deck.slides.length} slides` });
  };
  const openDeck = async (id: number) => {
    const row = await queryClient.fetchQuery(trpc.presentations.get.queryOptions({ id }));
    mutate(slideDeckSchema.parse(row.deck), false);
    historyRef.current = { past: [], future: [] };
    setDeckId(row.id);
    setBaseUpdatedAt(row.updatedAt);
    setSlideIndex(0);
    setDirty(false);
    try {
      const raw = readScopedMirror(RECOVERY_KEY);
      const snapshot = raw ? JSON.parse(raw) : null;
      if (
        snapshot?.deckId === row.id &&
        shouldOfferRecovery(
          { ...snapshot, deck: slideDeckSchema.parse(snapshot.deck) },
          slideDeckSchema.parse(row.deck),
          row.updatedAt,
        )
      ) {
        setRecovery(slideDeckSchema.parse(snapshot.deck));
      } else {
        setRecovery(null);
      }
    } catch {
      setRecovery(null);
    }
  };
  useSlideContributions({
    deck,
    slide,
    slideIndex,
    selected,
    dirty,
    sorter,
    showGrid,
    presentations: list.data ?? [],
    openDeck,
    mutate,
    mutateSlide,
    mutateShape,
    setSelectedId,
    setSlideIndex,
    setSorter,
    setShowGrid,
    addSlide,
    insertKind,
    addShape,
    save,
    undo,
    redo,
    startPresent,
    doExport,
    newPresentation: () => {
      mutate(blankDeck(), false);
      historyRef.current = { past: [], future: [] };
      setDeckId(null);
      setSlideIndex(0);
    },
    newFromTemplate: (templateId) => {
      mutate(createDeckFromTemplate(templateId), false);
      historyRef.current = { past: [], future: [] };
      setDeckId(null);
      setSlideIndex(0);
      setSelectedId(null);
    },
    saveCopy: () => {
      void duplicateDeck
        .mutateAsync({ deck: deckRef.current })
        .then((row) => {
          fireAndForget(
            'invalidate presentations list queries',
            queryClient.invalidateQueries({
              queryKey: trpc.presentations.list.queryKey(),
            }),
          );
          toast.add({ title: `Saved copy \u201c${row.name}\u201d` });
        })
        .catch((error) => toast.add({ title: 'Save a copy failed', description: String(error) }));
    },
    importPptx: () => fileRef.current?.click(),
    repeatLabel: repeatAction?.label ?? '',
    repeatLast,
    selectShapes,
    copySelection: clipboard.copySelection,
    cutSelection: clipboard.cutSelection,
    pasteFromHistory: clipboard.pasteFromHistory,
    pasteSpecial: (mode) => {
      const payload = clipboard.clipboardHistory[0];
      if (payload) clipboard.doPaste(payload, mode);
      else toast.add({ title: 'Clipboard is empty — copy a shape or slide first' });
    },
    copyPayload: clipboard.copyPayload,
    clipboardOpen: clipboard.clipboardOpen,
    setClipboardOpen: clipboard.setClipboardOpen,
    painter: clipboard.painter,
    setPainter: clipboard.setPainter,
  });

  const scale = canvasWidth / deck.widthIn;
  const snap = (v: number) => (showGrid ? Math.round(v * 10) / 10 : v);
  const onPointerDown = (
    e: React.PointerEvent,
    shape: SlideShape,
    mode: 'move' | 'resize' | 'rotate',
  ) => {
    e.stopPropagation();
    if (clipboard.painter && mode === 'move') {
      mutateShape(shape.id, applyFormat(shape, clipboard.painter.paint));
      if (!clipboard.painter.locked) clipboard.setPainter(null);
      setSelectedId(shape.id);
      return;
    }
    // Ctrl/Cmd-drag copies the shape, then drags the copy.
    if ((e.ctrlKey || e.metaKey) && mode === 'move' && !shape.locked) {
      const copy = { ...shape, id: Math.random().toString(36).slice(2, 10), role: 'none' as const };
      mutateSlide((sl) => ({ ...sl, shapes: [...sl.shapes, copy] }));
      setSelectedId(copy.id);
      dragRef.current = { id: copy.id, mode, startX: e.clientX, startY: e.clientY, orig: copy };
    } else {
      if (e.shiftKey && mode === 'move') {
        setSelectedIds((prev) =>
          prev.includes(shape.id) ? prev.filter((id) => id !== shape.id) : [...prev, shape.id],
        );
        setSelectedId(shape.id);
        return;
      }
      const members = groupMemberIds(slide.shapes, shape.id);
      setSelectedIds(members);
      setSelectedId(shape.id);
      if (shape.locked) return;
      dragRef.current = { id: shape.id, mode, startX: e.clientX, startY: e.clientY, orig: shape };
    }
    const move = (ev: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      const dx = (ev.clientX - drag.startX) / scale;
      const dy = (ev.clientY - drag.startY) / scale;
      // Drag updates bypass history; one entry is recorded on pointer-up.
      const next = {
        ...deckRef.current,
        slides: deckRef.current.slides.map((s, i) =>
          i === slideIndex
            ? {
                ...s,
                shapes: s.shapes.map((sh) =>
                  sh.id === drag.id
                    ? {
                        ...sh,
                        ...(drag.mode === 'move'
                          ? isInk(drag.orig)
                            ? moveInk(drag.orig, snap(dx), snap(dy))
                            : { x: snap(drag.orig.x + dx), y: snap(drag.orig.y + dy) }
                          : drag.mode === 'rotate'
                            ? {
                                rotation:
                                  Math.round(
                                    ((Math.atan2(
                                      ev.clientY - (drag.startY + (drag.orig.h / 2) * scale + 24),
                                      ev.clientX - drag.startX,
                                    ) *
                                      180) /
                                      Math.PI +
                                      90) %
                                      360,
                                  ) || 0,
                              }
                            : isInk(drag.orig)
                              ? resizeInk(
                                  drag.orig,
                                  Math.max(0.2, snap(drag.orig.w + dx)),
                                  Math.max(0.15, snap(drag.orig.h + dy)),
                                )
                              : {
                                  w: Math.max(0.2, snap(drag.orig.w + dx)),
                                  h: Math.max(0.15, snap(drag.orig.h + dy)),
                                }),
                      }
                    : sh,
                ),
              }
            : s,
        ),
      };
      setDeck(next);
      setDirty(true);
      persistSlideDeck(next);
    };
    const up = () => {
      dragRef.current = null;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    historyRef.current.past.push({ deck: deckRef.current, label: 'Move shape' });
    historyRef.current.future = [];
    setHistoryVersion((v) => v + 1);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  return {
    ...core,
    clipboard,
    addShape,
    insertGalleryShape,
    selectShapes,
    doImport,
    openDeck,
    scale,
    onPointerDown,
  };
}
