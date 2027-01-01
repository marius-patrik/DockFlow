import { removeScopedMirror } from '@dockflow/lib/account-mirror/remove-scoped-mirror';
import { PanelLoading, SignInRequired } from '@dockflow/lib/components/PanelStates';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { toast } from '@dockflow/lib/components/ui/toast';
import { getAccountLocale } from '@dockflow/lib/date-time/account-locale';
import { alignShapeToSlide } from '@dockflow/plugin-slide/functions/align-shape-to-slide';
import { applyLayoutToSlide } from '@dockflow/plugin-slide/functions/apply-layout-to-slide';
import { arrangeShape } from '@dockflow/plugin-slide/functions/arrange-shape';
import { autoFormatLine } from '@dockflow/plugin-slide/functions/auto-format-line';
import { autoFormatText } from '@dockflow/plugin-slide/functions/auto-format-text';
import { detectHyperlink } from '@dockflow/plugin-slide/functions/detect-hyperlink';
import { duplicateSlide } from '@dockflow/plugin-slide/functions/duplicate-slide';
import { formatShowClock } from '@dockflow/plugin-slide/functions/format-show-clock';
import { ImagePlus } from 'lucide-react';
import { autoCorrectText } from '../functions/auto-correct-text';
import { captureFormat, moveSlides } from '../functions/slide-clipboard';
import type { SlideTextMatch } from '../functions/slide-editing';
import { drawnTableShape } from '../functions/slide-insert';

import { makeSlideShape, type Slide, type SlideShape } from '../functions/slide-model';
import type { AlignMode, ArrangeMode } from '../functions/slide-operations';
import type { ShowInkStroke } from '../functions/slide-show';
import { useSlidePanel } from './SlidePanel/use-slide-panel';
import { RECOVERY_KEY, useSlidePanelCore } from './SlidePanel/use-slide-panel-core';
import { SlideCanvas } from './slide/SlideCanvas';
import { SlideClipboardPane } from './slide/SlideClipboardPane';
import { saveEditingPrefs } from './slide/SlideEditingSection';
import { IDLE_DRAW_TABLE } from './slide/SlideInsertSection';
import { SlideInspector } from './slide/SlideInspector';
import { SlidePanelBanners } from './slide/SlidePanelBanners';
import { SlideThumbnail } from './slide/SlideThumbnail';
export function SlidePanel() {
  const core = useSlidePanel(useSlidePanelCore());
  const {
    session,
    isPending,
    deck,
    deckId,
    setDeckId,
    setBaseUpdatedAt,
    slideIndex,
    setSlideIndex,
    selectedId,
    setSelectedId,
    selectedIds,
    setSelectedIds,
    editingId,
    setEditingId,
    setDirty,
    recovery,
    setRecovery,
    presenting,
    presentStep,
    setPresentStep,
    blankScreen,
    setBlankScreen,
    showTool,
    setShowTool,
    showInk,
    setShowInk,
    showPaused,
    setShowPaused,
    showAllSlides,
    setShowAllSlides,
    showZoom,
    setShowZoom,
    pointerHidden,
    typedNumber,
    rehearsing,
    setRehearsing,
    showElapsed,
    inkStrokeRef,
    touchRef,
    sorter,
    transitionPreviewNonce,
    setTransitionPreviewNonce,
    transitionPainter,
    setTransitionPainter,
    selectedSlides,
    setSelectedSlides,
    zoom,
    setZoom,
    editingPrefs,
    setEditingPrefs,
    findQuery,
    setFindQuery,
    repeatAction,
    showGrid,
    drawTable,
    setDrawTable,
    draw,
    setDraw,
    canvasRef,
    fileRef,
    historyRef,
    dragSlideRef,
    slide,
    selected,
    fontScale,
    mutate,
    mutateSlide,
    mutateShape,
    undo,
    historyJump,
    repeatLast,
    addSlide,
    showSettings,
    endShow,
    presentAdvance,
    startPresent,
    addShape,
    insertGalleryShape,
    selectShapes,
    doImport,
    openDeck,
    onPointerDown,
    clipboard,
    presenter,
    captions,
    scale,
  } = core;
  if (isPending) return <PanelLoading label="Loading Slide…" />;
  if (!session) return <SignInRequired />;

  const renderSlide = (target: Slide, index: number, interactive: boolean) => (
    <SlideCanvas
      deck={deck}
      target={target}
      index={index}
      interactive={interactive}
      presenting={presenting}
      presentStep={presentStep}
      showGrid={showGrid}
      scale={scale}
      fontScale={fontScale}
      selectedId={selectedId}
      selectedIds={selectedIds}
      editingId={editingId}
      findQuery={findQuery}
      spellcheck={editingPrefs.spellcheck}
      drawTable={drawTable}
      onDrawTable={setDrawTable}
      draw={draw}
      onDraw={setDraw}
      onAddShape={addShape}
      onMutateShapes={(fn) => mutateSlide((sl) => ({ ...sl, shapes: fn(sl.shapes) }))}
      onSelectShapes={selectShapes}
      canvasRef={canvasRef}
      onPointerDown={onPointerDown}
      onBackgroundPointerDown={() => {
        setSelectedId(null);
        setSelectedIds([]);
        setEditingId(null);
      }}
      onDoubleClick={(s) => setEditingId(s.id)}
      onTextChange={(s, text) => {
        // AutoCorrect/AutoFormat on word boundaries (slice 9, §2.6).
        let next = text;
        const patch: Partial<SlideShape> = {};
        if (/[\s.,;:!?)]$/.test(text)) {
          next = autoCorrectText(next, editingPrefs).text;
          if (editingPrefs.autoFormat) next = autoFormatText(next);
          const firstLine = next.split('\n')[0] ?? '';
          const formatted = autoFormatLine(firstLine);
          if (editingPrefs.autoFormat && formatted.listType !== 'none' && s.listType === 'none') {
            patch.listType = formatted.listType;
            patch.bulletChar = formatted.bulletChar;
            patch.numberStart = formatted.numberStart;
            next = [formatted.text, ...next.split('\n').slice(1)].join('\n');
          }
          const link = detectHyperlink(next);
          if (link && !s.hyperlink) patch.hyperlink = link;
        }
        mutateShape(s.id, { ...patch, text: next });
      }}
      onShapePatch={(s, patch) => mutateShape(s.id, patch)}
      onEditEnd={() => setEditingId(null)}
    />
  );

  const thumbnail = (s: Slide, i: number) => (
    <SlideThumbnail
      key={s.id}
      deck={deck}
      slide={s}
      index={i}
      active={i === slideIndex}
      multiSelected={selectedSlides.includes(i)}
      dragSlideRef={dragSlideRef}
      onSelect={(index, e) => {
        setSelectedId(null);
        if (e.shiftKey) {
          const from = Math.min(slideIndex, index);
          const to = Math.max(slideIndex, index);
          setSelectedSlides(Array.from({ length: to - from + 1 }, (_, k) => from + k));
        } else if (e.ctrlKey || e.metaKey) {
          setSelectedSlides((prev) =>
            prev.includes(index)
              ? prev.filter((x) => x !== index)
              : [...prev, index].sort((a, b) => a - b),
          );
          setSlideIndex(index);
        } else {
          setSelectedSlides([]);
          setSlideIndex(index);
        }
      }}
      onContextMenu={(index) => {
        if (!selectedSlides.includes(index)) setSelectedSlides([index]);
        setSlideIndex(index);
        setSelectedId(null);
        clipboard.setClipboardOpen(true);
      }}
      onDragStartSlide={(index) => {
        if (!selectedSlides.includes(index)) setSelectedSlides([index]);
      }}
      onDropSlide={(to) => {
        const from = dragSlideRef.current;
        dragSlideRef.current = null;
        if (from === null) return;
        const indexes = selectedSlides.includes(from) ? selectedSlides : [from];
        mutate(moveSlides(deck, indexes, to));
        setSlideIndex(to);
        setSelectedSlides([]);
      }}
    />
  );

  const toolButton = (tool: typeof showTool, label: string) => (
    <Button
      variant="secondary"
      size="sm"
      key={tool}
      type="button"
      aria-pressed={showTool === tool}
      data-highlight-active={showTool === tool || undefined}
      className="rounded border px-2 py-1 text-xs"
      onClick={(e) => {
        e.stopPropagation();
        setShowTool(tool);
      }}
    >
      {label}
    </Button>
  );

  if (presenting) {
    return (
      // Application region: click advances, and Enter/Space on the
      // focused presentation surface do the same. The global show-key
      // handler owns every other key (arrows, digits, blank, end), so
      // the local handler stops propagation for the keys it handles
      // and leaves typed-number/kiosk/rehearsal cases to the global one.
      <div
        role="application"
        aria-label="Presentation"
        tabIndex={-1}
        className="flex h-full flex-col p-4 outline-none"
        style={{ background: blankScreen ?? '#000000', cursor: pointerHidden ? 'none' : undefined }}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key !== 'Enter' && e.key !== ' ') return;
          if (typedNumber || rehearsing || showSettings.type === 'kiosk') return;
          e.preventDefault();
          e.stopPropagation();
          presentAdvance(1);
        }}
        onClick={(e) => {
          if (e.ctrlKey) {
            setShowTool('laser');
            return;
          }
          if (!blankScreen && showTool === 'arrow' && slide.transition.advanceOnClick)
            presentAdvance(1);
        }}
        onWheel={(e) => {
          if (Math.abs(e.deltaY) > 40) presentAdvance(e.deltaY > 0 ? 1 : -1);
        }}
        onTouchStart={(e) => {
          touchRef.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          const start = touchRef.current;
          touchRef.current = null;
          const end = e.changedTouches[0]?.clientX ?? start;
          if (start !== null && end !== null && Math.abs(end - start) > 50)
            presentAdvance(end < start ? 1 : -1);
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div aria-live="polite" className="sr-only">
          Slide {presenter.position} of {presenter.total}: {presenter.title}
        </div>
        {!blankScreen && (
          <div
            className={`flex min-h-0 flex-1 gap-4 ${showSettings.presenterView ? '' : 'items-center justify-center'}`}
          >
            <div
              key={slide.id}
              className="relative w-full max-w-(--layout-slide-max-width) self-center"
              style={showZoom ? { transform: 'scale(1.6)', transformOrigin: 'center' } : undefined}
              onPointerDown={(e) => {
                if (showTool !== 'pen' && showTool !== 'highlighter' && showTool !== 'eraser')
                  return;
                const r = e.currentTarget.getBoundingClientRect();
                const point = {
                  x: (e.clientX - r.left) / r.width,
                  y: (e.clientY - r.top) / r.height,
                };
                if (showTool === 'eraser') {
                  setShowInk((ink) =>
                    ink.filter(
                      (stroke) =>
                        stroke.slideIndex !== slideIndex ||
                        !stroke.points.some(
                          (pt) => Math.hypot(pt.x - point.x, pt.y - point.y) < 0.05,
                        ),
                    ),
                  );
                  return;
                }
                inkStrokeRef.current = {
                  slideIndex,
                  tool: showTool,
                  color: showTool === 'pen' ? '#ef4444' : '#facc15',
                  points: [point],
                };
              }}
              onPointerMove={(e) => {
                if (!inkStrokeRef.current) return;
                const r = e.currentTarget.getBoundingClientRect();
                inkStrokeRef.current.points.push({
                  x: (e.clientX - r.left) / r.width,
                  y: (e.clientY - r.top) / r.height,
                });
                setShowInk((ink) => [
                  ...ink.filter((x) => x !== inkStrokeRef.current),
                  inkStrokeRef.current as ShowInkStroke,
                ]);
              }}
              onPointerUp={() => {
                inkStrokeRef.current = null;
              }}
            >
              {renderSlide(slide, slideIndex, false)}
              <svg
                className="pointer-events-none absolute inset-0 h-full w-full"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                {showInk
                  .filter((stroke) => stroke.slideIndex === slideIndex)
                  .map((stroke, _i) => (
                    <polyline
                      key={`${stroke.slideIndex}-${stroke.color}-${stroke.points.length}-${stroke.points[0]?.x ?? 0}`}
                      fill="none"
                      stroke={stroke.color}
                      strokeWidth={stroke.tool === 'pen' ? 0.4 : 1.2}
                      strokeOpacity={stroke.tool === 'pen' ? 1 : 0.5}
                      points={stroke.points.map((pt) => `${pt.x * 100},${pt.y * 100}`).join(' ')}
                    />
                  ))}
              </svg>
              {captions && (
                <div
                  className={`absolute inset-x-0 ${showSettings.captionPosition === 'top' ? 'top-2' : 'bottom-2'} mx-auto w-fit max-w-[90%] rounded bg-black/80 px-3 py-1 text-center text-white ${showSettings.captionFontSize === 'large' ? 'text-2xl' : showSettings.captionFontSize === 'small' ? 'text-sm' : 'text-lg'}`}
                >
                  {captions}
                </div>
              )}
            </div>
            {showSettings.presenterView && (
              <aside className="flex w-72 shrink-0 flex-col gap-3 overflow-y-auto rounded bg-foreground p-3 text-background">
                <div className="text-sm">
                  {formatShowClock(showElapsed)} ·{' '}
                  {new Date().toLocaleTimeString(getAccountLocale().locale, {
                    timeZone: getAccountLocale().timeZone,
                  })}{' '}
                  · {presenter.position}/{presenter.total}
                </div>
                {presenter.nextIndex !== null && (
                  <div>
                    <div className="mb-1 text-xs opacity-70">Next</div>
                    {renderSlide(
                      deck.slides[presenter.nextIndex] ?? slide,
                      presenter.nextIndex,
                      false,
                    )}
                  </div>
                )}
                <div className="whitespace-pre-wrap text-sm">{presenter.notes || 'No notes'}</div>
                <Button
                  variant="plain"
                  size="none"
                  type="button"
                  className="rounded border px-2 py-1 text-xs"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowAllSlides((v) => !v);
                  }}
                >
                  See all slides
                </Button>
                {showAllSlides && (
                  <div className="grid grid-cols-3 gap-1">
                    {presenter.sequence.map((i) => (
                      <Button
                        variant="plain"
                        size="none"
                        key={i}
                        type="button"
                        className="rounded border p-1 text-xs"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSlideIndex(i);
                          setPresentStep(0);
                          setShowAllSlides(false);
                        }}
                      >
                        {i + 1}
                      </Button>
                    ))}
                  </div>
                )}
              </aside>
            )}
          </div>
        )}
        <div
          role="toolbar"
          aria-label="Presentation tools"
          className="flex flex-wrap items-center gap-1 pt-2 text-white"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          {toolButton('arrow', 'Arrow')}
          {toolButton('pen', 'Pen')}
          {toolButton('highlighter', 'Highlighter')}
          {toolButton('laser', 'Laser')}
          {toolButton('eraser', 'Eraser')}
          <Button
            variant="plain"
            size="none"
            type="button"
            className="rounded border px-2 py-1 text-xs"
            onClick={() => setBlankScreen(blankScreen === 'black' ? null : 'black')}
          >
            Black
          </Button>
          <Button
            variant="plain"
            size="none"
            type="button"
            className="rounded border px-2 py-1 text-xs"
            onClick={() => setBlankScreen(blankScreen === 'white' ? null : 'white')}
          >
            White
          </Button>
          <Button
            variant="plain"
            size="none"
            type="button"
            className="rounded border px-2 py-1 text-xs"
            onClick={() => setShowPaused((v) => !v)}
          >
            {showPaused ? 'Resume' : 'Pause'}
          </Button>
          <Button
            variant="plain"
            size="none"
            type="button"
            className="rounded border px-2 py-1 text-xs"
            onClick={() => setShowZoom((v) => !v)}
          >
            Zoom
          </Button>
          <Button
            variant="plain"
            size="none"
            type="button"
            className="rounded border px-2 py-1 text-xs"
            onClick={() => presentAdvance(-1)}
          >
            Previous
          </Button>
          <Button
            variant="plain"
            size="none"
            type="button"
            className="rounded border px-2 py-1 text-xs"
            onClick={() => presentAdvance(1)}
          >
            Next
          </Button>
          <span className="text-xs">
            {rehearsing
              ? `Rehearsing ${formatShowClock(showElapsed)}`
              : `${presenter.position}/${presenter.total}`}
            {typedNumber ? ` · go to ${typedNumber}` : ''}
          </span>
          <Button
            variant="plain"
            size="none"
            type="button"
            className="ms-auto rounded border px-2 py-1 text-xs"
            onClick={endShow}
          >
            End show
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0">
      <input
        ref={fileRef}
        type="file"
        accept=".pptx"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void doImport(f);
          e.target.value = '';
        }}
      />
      {clipboard.clipboardOpen && (
        <SlideClipboardPane
          history={clipboard.clipboardHistory}
          defaultMode={clipboard.defaultPasteMode}
          painterArmed={Boolean(clipboard.painter)}
          painterLocked={Boolean(clipboard.painter?.locked)}
          onPaste={clipboard.doPaste}
          onPasteAll={clipboard.pasteAll}
          onClear={() => clipboard.setClipboardHistory([])}
          onRemove={(index) =>
            clipboard.setClipboardHistory((history) => history.filter((_, i) => i !== index))
          }
          onDefaultMode={clipboard.setDefaultPasteMode}
          onPainter={(lock) => {
            if (clipboard.painter && !lock) clipboard.setPainter(null);
            else if (selected)
              clipboard.setPainter({ paint: captureFormat(selected), locked: lock });
            else toast.add({ title: 'Select a shape to copy its formatting' });
          }}
          onClose={() => clipboard.setClipboardOpen(false)}
        />
      )}
      <aside className="flex w-44 shrink-0 flex-col gap-2 overflow-y-auto border-e p-2">
        <Input
          className="h-7 w-full text-sm"
          value={deck.title}
          disabled={deck.final}
          onChange={(e) => mutate({ ...deck, title: e.target.value }, false)}
          aria-label="Presentation title"
        />
        {deck.slides.map(thumbnail)}
        <div className="flex gap-1">
          <Button
            variant="outline"
            size="sm"
            type="button"
            className="flex-1"
            onClick={() => {
              mutate({
                ...deck,
                slides: [
                  ...deck.slides.slice(0, slideIndex + 1),
                  duplicateSlide(slide),
                  ...deck.slides.slice(slideIndex + 1),
                ],
              });
              setSlideIndex(slideIndex + 1);
            }}
          >
            Duplicate
          </Button>
          <Button
            variant="outline"
            size="sm"
            type="button"
            className="flex-1"
            disabled={deck.slides.length <= 1}
            onClick={() => {
              mutate({ ...deck, slides: deck.slides.filter((_, i) => i !== slideIndex) });
              setSlideIndex(Math.max(0, slideIndex - 1));
            }}
          >
            Delete
          </Button>
        </div>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className="mt-auto"
          onClick={() => document.getElementById('slide-insert-image')?.click()}
        >
          <ImagePlus className="h-4 w-4" /> Insert image
        </Button>
        <input
          id="slide-insert-image"
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            const reader = new FileReader();
            reader.onload = () =>
              addShape(
                makeSlideShape({
                  kind: 'image',
                  name: f.name,
                  x: 4,
                  y: 2,
                  w: 5,
                  h: 3.5,
                  imageDataUrl: String(reader.result),
                }),
              );
            reader.readAsDataURL(f);
          }}
        />
      </aside>
      <main className="flex min-w-0 flex-1 flex-col gap-2 overflow-auto bg-muted/40 p-6">
        <SlidePanelBanners
          recovery={recovery}
          onRestoreRecovery={() => {
            if (recovery) mutate(recovery, false);
            setRecovery(null);
            setDirty(true);
          }}
          onDiscardRecovery={() => {
            removeScopedMirror(RECOVERY_KEY);
            setRecovery(null);
          }}
          pasteOptions={clipboard.pasteOptions}
          onPasteOption={(mode) => {
            // Re-paste in the chosen mode instead of the last paste.
            if (!clipboard.pasteOptions) return;
            undo();
            clipboard.doPaste(clipboard.pasteOptions, mode);
          }}
          onDismissPasteOptions={() => clipboard.setPasteOptions(null)}
          final={deck.final ?? false}
        />
        {sorter ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3">
            {deck.slides.map(thumbnail)}
          </div>
        ) : (
          <>
            <div
              key={transitionPreviewNonce}
              className="mx-auto w-full"
              style={{ maxWidth: `${zoom * 100}%` }}
            >
              {renderSlide(slide, slideIndex, true)}
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>Zoom</span>
              <input
                type="range"
                min={0.4}
                max={1.6}
                step={0.05}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                aria-label="Canvas zoom"
              />
              <span>{Math.round(zoom * 100)}%</span>
              <Button
                variant="plain"
                size="none"
                type="button"
                className="rounded border px-2 py-0.5"
                onClick={() => setZoom(1)}
              >
                Fit
              </Button>
            </div>
            <Textarea
              className="min-h-16 w-full rounded-md border bg-background p-2 text-sm"
              placeholder="Speaker notes"
              aria-label="Speaker notes"
              value={slide.notes}
              onChange={(e) => mutateSlide((s) => ({ ...s, notes: e.target.value }))}
            />
          </>
        )}
      </main>
      <SlideInspector
        deck={deck}
        slide={slide}
        selected={selected}
        onDeck={(patch) => mutate({ ...deck, ...patch })}
        onSlide={(patch) => mutateSlide((s) => ({ ...s, ...patch }))}
        onShape={mutateShape}
        onApplyLayout={(layout) => mutateSlide((s) => applyLayoutToSlide(s, layout, deck))}
        onTransitionPreview={() => setTransitionPreviewNonce((n) => n + 1)}
        onArmTransitionPainter={(locked) =>
          setTransitionPainter((prev) => (prev && !locked ? null : { from: slideIndex, locked }))
        }
        transitionPainterArmed={transitionPainter !== null}
        onArrange={(mode: ArrangeMode) => {
          if (selected)
            mutateSlide((s) => ({ ...s, shapes: arrangeShape(s.shapes, selected.id, mode) }));
        }}
        onAlign={(mode: AlignMode) => {
          if (selected)
            mutateSlide((s) => ({
              ...s,
              shapes: s.shapes.map((sh) =>
                sh.id === selected.id ? alignShapeToSlide(sh, deck, mode) : sh,
              ),
            }));
        }}
        editingPrefs={editingPrefs}
        onEditingPrefs={(prefs) => {
          setEditingPrefs(prefs);
          saveEditingPrefs(prefs);
        }}
        findQuery={findQuery}
        onFindQuery={setFindQuery}
        onJumpToMatch={(match: SlideTextMatch) => {
          setSlideIndex(match.slideIndex);
          setSelectedId(match.shapeId || null);
          setSelectedIds(match.shapeId ? [match.shapeId] : []);
        }}
        historyLabels={{
          past: historyRef.current.past.map((entry) => entry.label),
          future: historyRef.current.future.map((entry) => entry.label),
        }}
        onHistoryJump={historyJump}
        repeatLabel={repeatAction?.label ?? ''}
        onRepeat={repeatLast}
        selectedIds={selectedIds}
        onShapes={(shapes) => mutateSlide((s) => ({ ...s, shapes }))}
        onInsertShape={insertGalleryShape}
        onSelectShapes={selectShapes}
        deckId={deckId}
        onNewSlide={() => addSlide()}
        onInsertShapeObject={addShape}
        drawTable={drawTable}
        draw={draw}
        onDraw={setDraw}
        onDrawTable={setDrawTable}
        onFinishDrawTable={() => {
          if (drawTable.rect) {
            addShape(drawnTableShape(drawTable.rect, drawTable.colDividers, drawTable.rowDividers));
          }
          setDrawTable(IDLE_DRAW_TABLE);
        }}
        onReplaceDeck={(next) => mutate(next)}
        onPresent={(fromBeginning) => startPresent(fromBeginning)}
        onRehearse={() => {
          setRehearsing(true);
          startPresent(true);
        }}
        onOpenPresentation={(id) => void openDeck(id)}
        onSavedCopy={(id, updatedAt) => {
          setDeckId(id);
          setBaseUpdatedAt(updatedAt);
          setDirty(false);
        }}
        onJumpToSlide={(index) => setSlideIndex(index)}
      />
    </div>
  );
}
