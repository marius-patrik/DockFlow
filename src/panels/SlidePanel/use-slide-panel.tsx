/** Extracted from ../SlidePanel.tsx (ratchet split): slide editing, clipboard and canvas actions hook (part 2). Behavior preserved verbatim. */
import { useEffect } from 'react';
import { persistSlideDeck } from '@/components/slide/persist-slide-deck';
import { toast } from '@/components/ui/toast';
import { applyFormat, parseClipboardPayload, pushClipboardHistory } from '@/lib/slide-clipboard';
import { groupMemberIds, makeGalleryShape } from '@/lib/slide-drawing';
import { selectAllShapeIds, smartPasteSpacing } from '@/lib/slide-editing';
import { shouldOfferRecovery } from '@/lib/slide-file';
import { SLIDE_FONT_SIZE, stepFontSize } from '@/lib/slide-font';
import { isInk, moveInk, resizeInk } from '@/lib/slide-ink';
import { blankDeck, makeSlideShape, type SlideShape, slideDeckSchema } from '@/lib/slide-model';
import { duplicateShape, duplicateSlide } from '@/lib/slide-operations';
import { shiftListLevels } from '@/lib/slide-paragraph';
import { jumpToSlideNumber, showKeyAction } from '@/lib/slide-show';
import { createDeckFromTemplate, SLIDE_TEMPLATES } from '@/lib/slide-templates';
import { useToolbarContributions } from '@/lib/toolbar';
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
    setSelectedSlides,
    clipboardHistory,
    setClipboardHistory,
    painter,
    setPainter,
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
    doPaste,
    copySelection,
    cutSelection,
    pasteFromHistory,
    save,
    addSlide,
    visibleIndexes,
    showSettings,
    endShow,
    presentAdvance,
    startPresent,
    clipboard,
  } = core;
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
          setSlideIndex(visibleIndexes[0]);
          setPresentStep(0);
        } else if (action === 'last') {
          setSlideIndex(visibleIndexes[visibleIndexes.length - 1]);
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
      if (e.key === 'Escape' && painter) {
        setPainter(null);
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
        if (clipboardHistory.length > 0) {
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
    painter,
    copySelection,
    cutSelection,
    clipboardHistory,
    pasteFromHistory,
    repeatLast,
    sorter,
    typedNumber,
    showSettings.type,
    rehearsing,
    endShow,
    setPainter,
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
          addShapeRef.current(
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
        const target = current?.shapes.find((sh) => sh.id === selectedId);
        if (target && target.kind !== 'table' && target.kind !== 'chart') {
          // Smart cut-and-paste spacing into the selected shape.
          mutateShape(target.id, { text: smartPasteSpacing(target.text, text, '') });
        } else {
          doPaste({ kind: 'text', text });
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [
    presenting,
    editingId,
    doPaste,
    mutateShape,
    selectedId,
    slideIndex,
    setClipboardHistory,
    deckRef.current.slides,
    addShapeRef.current,
  ]);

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
      const raw = localStorage.getItem(RECOVERY_KEY);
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
  useToolbarContributions('slide', {
    actions: [
      {
        id: 'slide.new',
        label: 'New presentation',
        onSelect: () => {
          mutate(blankDeck(), false);
          historyRef.current = { past: [], future: [] };
          setDeckId(null);
          setSlideIndex(0);
        },
      },
      { id: 'slide.save', label: 'Save', disabled: !dirty, onSelect: () => void save() },
      { id: 'slide.undo', label: 'Undo', onSelect: undo },
      { id: 'slide.redo', label: 'Redo', onSelect: redo },
      { id: 'slide.add-slide', label: 'Add slide', onSelect: () => addSlide() },
      { id: 'slide.present', label: 'Present', onSelect: () => startPresent(false) },
      { id: 'slide.export', label: 'Export PPTX', onSelect: () => void doExport() },
      { id: 'slide.import', label: 'Import PPTX', onSelect: () => fileRef.current?.click() },
      {
        id: 'slide.repeat',
        label: repeatAction?.label ?? 'Repeat',
        disabled: !repeatAction,
        onSelect: repeatLast,
      },
      {
        id: 'slide.open',
        label: 'Open presentation',
        submenu: (list.data ?? []).map((row) => ({
          id: `slide.open.${row.id}`,
          label: row.name,
          onSelect: () => void openDeck(row.id),
        })),
      },
      {
        id: 'slide.new-from-template',
        label: 'New from template',
        submenu: SLIDE_TEMPLATES.map((template) => ({
          id: `slide.template.${template.id}`,
          label: template.label,
          onSelect: () => {
            mutate(createDeckFromTemplate(template.id), false);
            historyRef.current = { past: [], future: [] };
            setDeckId(null);
            setSlideIndex(0);
            setSelectedId(null);
          },
        })),
      },
      {
        id: 'slide.save-copy',
        label: 'Save a copy',
        onSelect: () => {
          void duplicateDeck
            .mutateAsync({ deck: deckRef.current })
            .then((row) => {
              void queryClient.invalidateQueries({
                queryKey: trpc.presentations.list.queryKey(),
              });
              toast.add({ title: `Saved copy "${row.name}"` });
            })
            .catch((error) =>
              toast.add({ title: 'Save a copy failed', description: String(error) }),
            );
        },
      },
      {
        id: 'slide.insert',
        label: 'Insert',
        submenu: [
          { id: 'slide.insert.text', label: 'Text box', onSelect: () => insertKind('text') },
          { id: 'slide.insert.shape', label: 'Shape', onSelect: () => insertKind('rect') },
          { id: 'slide.insert.line', label: 'Line', onSelect: () => insertKind('line') },
        ],
      },
      {
        id: 'slide.sorter',
        label: 'Slide sorter',
        checked: sorter,
        onSelect: () => setSorter(!sorter),
      },
      {
        id: 'slide.grid',
        label: 'Show grid',
        checked: showGrid,
        onSelect: () => setShowGrid(!showGrid),
      },
    ],
    menus: {
      edit: [
        { id: 'edit.copy', label: 'Copy', onSelect: clipboard.copySelection },
        { id: 'edit.cut', label: 'Cut', onSelect: clipboard.cutSelection },
        { id: 'edit.paste', label: 'Paste', onSelect: clipboard.pasteFromHistory },
        {
          id: 'slide.clipboard',
          label: 'Clipboard pane',
          checked: clipboard.clipboardOpen,
          onSelect: () => clipboard.setClipboardOpen(!clipboard.clipboardOpen),
        },
      ],
    },
    status: [
      {
        id: 'slide.position',
        label: `Slide ${slideIndex + 1} of ${deck.slides.length}${dirty ? ' · unsaved' : ''}`,
      },
    ],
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
    addShape,
    insertGalleryShape,
    selectShapes,
    doImport,
    openDeck,
    scale,
    onPointerDown,
  };
}
