import { BoardSyncSection } from '@/components/kicad/BoardSyncSection';
import { DesignBlocksSection } from '@/components/kicad/DesignBlocksSection';
import { SchematicCanvasSection } from '@/components/kicad/SchematicCanvasSection';
import { SchematicChecksSection } from '@/components/kicad/SchematicChecksSection';
import { SchematicDirectivesSection } from '@/components/kicad/SchematicDirectivesSection';
import { SchematicEditSection } from '@/components/kicad/SchematicEditSection';
import { SchematicGraphicsSection } from '@/components/kicad/SchematicGraphicsSection';
import { SchematicHierarchySection } from '@/components/kicad/SchematicHierarchySection';
import { SchematicSymbolsSection } from '@/components/kicad/SchematicSymbolsSection';
import { SchematicWiringSection } from '@/components/kicad/SchematicWiringSection';
import { PanelSidebar } from '@/components/PanelSidebar';
import { PanelEmpty } from '@/components/PanelStates';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ctxAttrs } from '@/lib/context-target';
import { addWire } from '@/lib/kicad/add-wire';
import { coordinateReadout } from '@/lib/kicad/coordinate-readout';
import { cycleSelection, formatMeasurement } from '@/lib/kicad/customisation';
import { dragSelection } from '@/lib/kicad/drag-selection';
import { pinchView } from '@/lib/kicad/pinch-view';
import { placeLabel } from '@/lib/kicad/place-label';
import { routeWire } from '@/lib/kicad/route-wire';
import {
  boxSelect,
  deleteSelection,
  historyState,
  netHighlight,
  pushHistory,
  zoomPreset,
} from '@/lib/kicad/schematic-editor';
import { snapEndpoint } from '@/lib/kicad/snap-endpoint';
import { toggleJunction } from '@/lib/kicad/toggle-junction';
import { toggleNoConnect } from '@/lib/kicad/toggle-no-connect';
import { wheelView } from '@/lib/kicad/wheel-view';
import { zoomPercent } from '@/lib/kicad/zoom-percent';
import type { KicadPanelState } from '@/panels/use-kicad-panel-state';

export function KicadSchematicSection({ state }: { state: KicadPanelState }) {
  const {
    session,
    t,
    i18n,
    preferences,
    announcement,
    setAnnouncement,
    searchInputRef,
    schematic,
    setSchematic,
    board,
    setBoard,
    setSubEditor,
    tool,
    setTool,
    routeMode,
    setRouteMode,
    labelKind,
    setLabelKind,
    labelShape,
    setLabelShape,
    placing,
    setPlacing,
    lastPlacedLibId,
    setSymbolEditorSeed,
    selected,
    setProbeFootprintUuid,
    selectedIds,
    selectionFilter,
    setSelectionFilter,
    hoverNet,
    setHoverNet,
    boxDrag,
    setBoxDrag,
    history,
    setHistory,
    schematicRef,
    commitSchematic,
    enterSheet,
    leaveSheet,
    hierarchyRoot,
    undoSchematic,
    redoSchematic,
    selectIds,
    canvasRef,
    commitRoot,
    locateMarker,
    wireStart,
    setWireStart,
    cursor,
    setCursor,
    inlineEdit,
    setInlineEdit,
    view,
    setView,
    relativeOrigin,
    setRelativeOrigin,
    spaceHeld,
    setSpaceHeld,
    setCursorActive,
    fileRef,
    pasteAnnotation,
    setPasteAnnotation,
    dragRef,
    panRef,
    pointersRef,
    pinchRef,
    updatePreferences,
    nets,
    erc,
    selectedSymbol,
    toSheet,
    placeSymbol,
    exportFile,
    importFile,
    hitSymbol,
    sheetStack,
  } = state;
  return (
    <div className="flex min-h-0 flex-1">
      <PanelSidebar
        id="kicad"
        side="left"
        defaultWidth={224}
        className="flex flex-col gap-2 overflow-y-auto border-e p-2"
      >
        <SchematicSymbolsSection
          schematic={schematic}
          accountKey={session?.user?.id ?? 'anonymous'}
          selectedUuid={selected}
          placing={placing}
          lastPlacedLibId={lastPlacedLibId}
          searchRef={searchInputRef}
          onPlacingChange={setPlacing}
          onCommit={commitSchematic}
          onEditInSymbolEditor={(def, copy) => {
            setSymbolEditorSeed({ def, copy, nonce: Date.now() });
            setSubEditor('symbol');
          }}
        />
        <SchematicEditSection
          schematic={schematic}
          selectionIds={selectedIds.length > 0 ? selectedIds : selected ? [selected] : []}
          primaryId={selected}
          historyLabel={historyState(history).label}
          canUndo={historyState(history).canUndo}
          canRedo={historyState(history).canRedo}
          onSelect={selectIds}
          onCommit={commitSchematic}
          onUndo={undoSchematic}
          onRedo={redoSchematic}
          onCentre={(x, y) => {
            const parent = canvasRef.current?.parentElement;
            if (!parent) return;
            setView((current) => ({
              ...current,
              x: parent.clientWidth / 2 - x * current.scale,
              y: parent.clientHeight / 2 - y * current.scale,
            }));
          }}
          onZoomPreset={(preset) => {
            const parent = canvasRef.current?.parentElement;
            if (!parent) return;
            setView((current) =>
              zoomPreset(
                preset,
                schematicRef.current,
                selectedIds.length > 0 ? selectedIds : selected ? [selected] : [],
                { width: parent.clientWidth, height: parent.clientHeight },
                current,
              ),
            );
          }}
          onFilterChange={setSelectionFilter}
          cursor={cursor}
          accountKey={session?.user?.id ?? 'anonymous'}
          pasteAnnotation={pasteAnnotation}
          onPasteAnnotationChange={setPasteAnnotation}
        />
        <SchematicCanvasSection
          preferences={preferences}
          onPreferencesChange={updatePreferences}
          cursor={cursor}
          relativeOrigin={relativeOrigin}
          onSetOrigin={() => setRelativeOrigin(cursor)}
          onResetOrigin={() => setRelativeOrigin([0, 0])}
          view={view}
        />
        <SchematicWiringSection
          schematic={schematic}
          tool={tool}
          routeMode={routeMode}
          labelKind={labelKind}
          labelShape={labelShape}
          cursor={cursor}
          selectedWireId={
            schematic.wires.find((wire) => selectedIds.includes(wire.uuid))?.uuid ?? null
          }
          onToolChange={setTool}
          onRouteModeChange={setRouteMode}
          onLabelKindChange={setLabelKind}
          onLabelShapeChange={setLabelShape}
          onCommit={commitSchematic}
        />
        <SchematicDirectivesSection
          schematic={schematic}
          selectedUuid={selected}
          onCommit={commitSchematic}
        />
        <SchematicHierarchySection
          schematic={schematic}
          root={hierarchyRoot}
          breadcrumb={['Root', ...sheetStack.map((frame) => frame.name)]}
          selectedSymbolUuids={schematic.symbols
            .filter((symbol) => selectedIds.includes(symbol.uuid) || symbol.uuid === selected)
            .map((symbol) => symbol.uuid)}
          onCommit={commitSchematic}
          onEnter={enterSheet}
          onLeave={leaveSheet}
        />
        <SchematicChecksSection
          schematic={schematic}
          root={hierarchyRoot}
          selectedUuid={selected}
          selectedUuids={selectedIds.length > 0 ? selectedIds : selected ? [selected] : []}
          onCommit={commitSchematic}
          onCommitRoot={commitRoot}
          onLocate={locateMarker}
        />
        <BoardSyncSection
          board={board}
          schematic={schematic}
          selectedSymbol={selectedSymbol ?? null}
          onApplyBoard={setBoard}
          onBackAnnotate={(next) => commitSchematic('Back-annotate from PCB', next)}
          onCrossProbeBoard={(footprintUuid) => {
            setProbeFootprintUuid(footprintUuid);
            setSubEditor('pcb');
          }}
        />
        <SchematicGraphicsSection schematic={schematic} onCommit={commitSchematic} />
        <DesignBlocksSection
          schematic={schematic}
          accountKey={session?.user?.id ?? 'anonymous'}
          selectionIds={selectedIds.length > 0 ? selectedIds : selected ? [selected] : []}
          onCommit={commitSchematic}
          onSelect={(ids) => selectIds(ids, ids[0] ?? null)}
        />
        <div className="border-t pt-2 text-xs text-muted-foreground">
          <p>
            {schematic.symbols.length} symbols · {nets.length} nets
            {hoverNet?.netName ? ` · net ${hoverNet.netName}` : ''}
          </p>
          {erc.slice(0, 4).map((marker) => (
            <p
              key={`${marker.rule}-${marker.message}`}
              className={marker.severity === 'error' ? 'text-destructive' : undefined}
            >
              {marker.message}
            </p>
          ))}
          {selectedSymbol && (
            <p className="mt-1">
              {selectedSymbol.reference} = {selectedSymbol.value}
              {selectedSymbol.footprint ? ` · ${selectedSymbol.footprint}` : ''}
            </p>
          )}
        </div>
      </PanelSidebar>
      <div className="relative min-w-0 flex-1 overflow-hidden">
        <div className="sr-only" role="status" aria-live="polite">
          {announcement}
        </div>
        <canvas
          ref={canvasRef}
          tabIndex={0}
          aria-label={`Schematic canvas. ${schematic.symbols.length} symbols, ${nets.length} nets. Tab cycles symbols, arrow keys nudge, R rotates, Delete removes.`}
          {...ctxAttrs('kicad-canvas', { label: 'Schematic canvas' })}
          className="h-full w-full touch-none focus-visible:outline-(length:--ring-width) focus-visible:outline-offset-[-2px]"
          style={{
            cursor: spaceHeld ? 'grab' : preferences.cursor === 'arrow' ? 'default' : 'none',
          }}
          onPointerEnter={() => setCursorActive(true)}
          onPointerLeave={() => setCursorActive(false)}
          onKeyDown={(event) => {
            if (event.key === ' ') {
              event.preventDefault();
              setSpaceHeld(true);
            } else if (
              !event.metaKey &&
              !event.ctrlKey &&
              !event.altKey &&
              event.key.toLowerCase() === 'o'
            ) {
              if (event.shiftKey) setRelativeOrigin([0, 0]);
              else setRelativeOrigin(cursor);
            } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
              event.preventDefault();
              if (event.shiftKey) redoSchematic();
              else undoSchematic();
            } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'y') {
              event.preventDefault();
              redoSchematic();
            } else if (event.key === 'Tab') {
              event.preventDefault();
              const next = cycleSelection(schematic.symbols, selected, event.shiftKey ? -1 : 1);
              selectIds(next ? [next] : [], next);
            } else if (event.key === 'Escape') {
              selectIds([], null);
              setPlacing(null);
              setWireStart(null);
              setTool('select');
            } else if (
              !event.metaKey &&
              !event.ctrlKey &&
              !event.altKey &&
              'wbljx'.includes(event.key.toLowerCase())
            ) {
              const key = event.key.toLowerCase();
              setTool(
                key === 'w'
                  ? 'wire'
                  : key === 'b'
                    ? 'bus'
                    : key === 'l'
                      ? 'label'
                      : key === 'j'
                        ? 'junction'
                        : 'no-connect',
              );
            } else if (event.key === 'Enter' && placing) {
              placeSymbol(placing, cursor[0], cursor[1]);
              if (!event.shiftKey) setPlacing(null);
            }
          }}
          onKeyUp={(event) => {
            if (event.key === ' ') setSpaceHeld(false);
          }}
          onBlur={() => setSpaceHeld(false)}
          onWheel={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            setView((current) =>
              wheelView(
                current,
                {
                  deltaX: event.deltaX,
                  deltaY: event.deltaY,
                  deltaMode: event.deltaMode,
                  ctrlKey: event.ctrlKey,
                  metaKey: event.metaKey,
                  anchorPx: { x: event.clientX - rect.left, y: event.clientY - rect.top },
                  viewport: { width: rect.width, height: rect.height },
                },
                preferences.wheelAction,
                event.shiftKey,
              ),
            );
          }}
          onPointerMove={(event) => {
            if (event.pointerType === 'touch' && !preferences.touchEnabled) return;
            if (pointersRef.current.has(event.pointerId)) {
              pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
            }
            if (pointersRef.current.size === 2 && pinchRef.current) {
              const [a, b] = [...pointersRef.current.values()];
              const distance = Math.hypot(a!.x - b!.x, a!.y - b!.y);
              const rect = event.currentTarget.getBoundingClientRect();
              const previousMid = {
                x: pinchRef.current.x - rect.left,
                y: pinchRef.current.y - rect.top,
              };
              const nextMid = {
                x: (a!.x + b!.x) / 2 - rect.left,
                y: (a!.y + b!.y) / 2 - rect.top,
              };
              const ratio =
                preferences.pinchZoom && pinchRef.current.distance > 0
                  ? distance / pinchRef.current.distance
                  : 1;
              setView((current) =>
                pinchView(
                  current,
                  previousMid,
                  preferences.twoFingerPan ? nextMid : previousMid,
                  ratio,
                ),
              );
              pinchRef.current = {
                distance,
                scale: view.scale,
                x: (a!.x + b!.x) / 2,
                y: (a!.y + b!.y) / 2,
              };
              return;
            }
            const point = toSheet(event);
            setCursor(point);
            if (boxDrag) setBoxDrag({ ...boxDrag, current: point });
            if (!dragRef.current && !panRef.current && tool === 'select' && !placing) {
              const highlight = netHighlight(schematicRef.current, {
                x: point[0],
                y: point[1],
              });
              const key = highlight.wireUuids.join(',');
              setHoverNet((current) =>
                (current?.wireUuids.join(',') ?? '') === key
                  ? current
                  : highlight.wireUuids.length > 0
                    ? highlight
                    : null,
              );
            }
            if (panRef.current) {
              setView((current) => ({
                ...current,
                x: panRef.current!.viewX + event.clientX - panRef.current!.x,
                y: panRef.current!.viewY + event.clientY - panRef.current!.y,
              }));
            }
            if (dragRef.current) {
              const drag = dragRef.current;
              const dx = point[0] - drag.start[0];
              const dy = point[1] - drag.start[1];
              if (dx !== 0 || dy !== 0) {
                drag.moved = true;
                setSchematic(dragSelection(drag.origin, drag.uuids, dx, dy).schematic);
              }
            }
          }}
          onPointerDown={(event) => {
            if (event.pointerType === 'touch' && !preferences.touchEnabled) return;
            pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
            if (pointersRef.current.size === 2) {
              const [a, b] = [...pointersRef.current.values()];
              pinchRef.current = {
                distance: Math.hypot(a!.x - b!.x, a!.y - b!.y),
                scale: view.scale,
                x: (a!.x + b!.x) / 2,
                y: (a!.y + b!.y) / 2,
              };
              dragRef.current = null;
              panRef.current = null;
              return;
            }
            const point = toSheet(event);
            if (event.button === 1 || spaceHeld) {
              event.preventDefault();
              panRef.current = {
                x: event.clientX,
                y: event.clientY,
                viewX: view.x,
                viewY: view.y,
              };
              return;
            }
            if (placing) {
              const keepPlacing = placeSymbol(placing, point[0], point[1]);
              if (!event.shiftKey && !keepPlacing) setPlacing(null);
              return;
            }
            if (tool === 'wire' || tool === 'bus') {
              const snapped = snapEndpoint(schematicRef.current, point)?.point ?? point;
              if (!wireStart) setWireStart(snapped);
              else {
                const result = addWire(
                  schematicRef.current,
                  routeWire(wireStart, snapped, routeMode),
                  { kind: tool === 'bus' ? 'bus' : 'wire' },
                );
                commitSchematic(tool === 'bus' ? 'Draw bus' : 'Draw wire', result.schematic);
                setWireStart(event.shiftKey ? snapped : null);
              }
              return;
            }
            if (tool === 'junction' || tool === 'no-connect') {
              const snapped = snapEndpoint(schematicRef.current, point)?.point ?? point;
              commitSchematic(
                tool === 'junction' ? 'Toggle junction' : 'Toggle no-connect',
                tool === 'junction'
                  ? toggleJunction(schematicRef.current, snapped).schematic
                  : toggleNoConnect(schematicRef.current, snapped).schematic,
              );
              return;
            }
            if (tool === 'label') {
              setInlineEdit({ kind: 'label', x: point[0], y: point[1], text: '' });
              return;
            }
            const hit = hitSymbol(point[0], point[1]);
            if (tool === 'delete') {
              if (hit) {
                commitSchematic(
                  `Delete ${hit.reference}`,
                  deleteSelection(schematicRef.current, [hit.uuid]),
                );
                selectIds([], null);
              }
              return;
            }
            if (hit && event.shiftKey) {
              const ids = selectedIds.includes(hit.uuid)
                ? selectedIds.filter((id) => id !== hit.uuid)
                : [...selectedIds, hit.uuid];
              selectIds(ids, hit.uuid);
              return;
            }
            if (!hit) {
              setBoxDrag({ start: point, current: point });
              if (!event.shiftKey) selectIds([], null);
              return;
            }
            const dragIds = selectedIds.includes(hit.uuid) ? selectedIds : [hit.uuid];
            selectIds(dragIds, hit.uuid);
            dragRef.current = {
              uuids: dragIds,
              start: point,
              origin: schematicRef.current,
              moved: false,
            };
          }}
          onPointerUp={(event) => {
            pointersRef.current.delete(event.pointerId);
            if (pointersRef.current.size < 2) pinchRef.current = null;
            if (boxDrag) {
              const [x1, y1] = boxDrag.start;
              const [x2, y2] = boxDrag.current;
              if (Math.abs(x2 - x1) > 0.5 || Math.abs(y2 - y1) > 0.5) {
                const ids = boxSelect(
                  schematicRef.current,
                  { minX: x1, minY: y1, maxX: x2, maxY: y2 },
                  x2 >= x1 ? 'contain' : 'intersect',
                  selectionFilter,
                );
                selectIds(
                  event.shiftKey ? [...new Set([...selectedIds, ...ids])] : ids,
                  ids[0] ?? selected,
                );
              }
              setBoxDrag(null);
            }
            if (dragRef.current?.moved) {
              const moved = schematicRef.current;
              setHistory((current) =>
                current.steps[current.index]?.schematic === moved
                  ? current
                  : pushHistory(current, 'Drag selection', moved),
              );
            }
            dragRef.current = null;
            panRef.current = null;
          }}
          onPointerCancel={(event) => {
            pointersRef.current.delete(event.pointerId);
            pinchRef.current = null;
            dragRef.current = null;
            panRef.current = null;
          }}
          onDoubleClick={(event) => {
            const point = toSheet(event);
            const sheetHit = schematic.sheets.find(
              (sheet) =>
                point[0] >= sheet.x &&
                point[0] <= sheet.x + sheet.width &&
                point[1] >= sheet.y &&
                point[1] <= sheet.y + sheet.height,
            );
            if (sheetHit) {
              enterSheet(sheetHit.uuid);
              return;
            }
            const hit = hitSymbol(point[0], point[1]);
            if (!hit) return;
            setInlineEdit({ kind: 'value', uuid: hit.uuid, text: hit.value });
          }}
        />
        {schematic.symbols.length === 0 && schematic.sheets.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <PanelEmpty
              kind="nothing-yet"
              title="Schematic"
              description="Pick a symbol from the library, click to place it, then wire pins together. Import a .kicad_sch from the File menu."
            >
              <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2">
                <Button size="sm" onClick={() => setTool('wire')}>
                  Draw a wire
                </Button>
                <Button size="sm" variant="outline" onClick={() => setTool('select')}>
                  Select tool
                </Button>
              </div>
            </PanelEmpty>
          </div>
        )}
        {inlineEdit && (
          <form
            className="absolute top-2 left-1/2 flex -translate-x-1/2 gap-1 rounded-md border bg-popover p-1 shadow"
            onSubmit={(event) => {
              event.preventDefault();
              const text = inlineEdit.text.trim();
              if (text && inlineEdit.kind === 'label') {
                try {
                  commitSchematic(
                    `Add label ${text}`,
                    placeLabel(schematicRef.current, {
                      text,
                      x: inlineEdit.x,
                      y: inlineEdit.y,
                      kind: labelKind,
                      ...(labelKind === 'label' ? {} : { shape: labelShape }),
                      autoplace: true,
                    }).schematic,
                  );
                } catch {
                  setAnnouncement(`Invalid label syntax: ${text}`);
                }
              }
              if (inlineEdit.kind === 'value') {
                commitSchematic('Edit value', {
                  ...schematicRef.current,
                  symbols: schematicRef.current.symbols.map((symbol) =>
                    symbol.uuid === inlineEdit.uuid ? { ...symbol, value: text } : symbol,
                  ),
                });
              }
              setInlineEdit(null);
            }}
          >
            <Input
              autoFocus
              value={inlineEdit.text}
              onChange={(event) => setInlineEdit({ ...inlineEdit, text: event.target.value })}
              placeholder={inlineEdit.kind === 'label' ? 'Net label' : 'Value'}
              aria-label={inlineEdit.kind === 'label' ? 'Net label' : 'Value'}
              className="h-8 w-44"
            />
            <Button size="sm" type="submit">
              OK
            </Button>
            <Button size="sm" variant="ghost" type="button" onClick={() => setInlineEdit(null)}>
              Cancel
            </Button>
          </form>
        )}
        <div
          className="pointer-events-none absolute bottom-2 start-2 rounded-md border bg-popover/90 px-2 py-1 font-mono text-xs"
          role="status"
        >
          {(() => {
            const readout = coordinateReadout(
              { x: cursor[0], y: cursor[1] },
              { x: relativeOrigin[0], y: relativeOrigin[1] },
            );
            const fmt = (value: number) =>
              formatMeasurement(value, preferences.unit, i18n.language, preferences.decimals);
            return `${t('pcbCanvas.absolute')} ${fmt(readout.absolute.x)}, ${fmt(readout.absolute.y)} · ${t('pcbCanvas.relative')} ${fmt(readout.relative.x)}, ${fmt(readout.relative.y)} · ${t('pcbCanvas.zoom', { percent: Math.round(zoomPercent(view)) })}`;
          })()}
        </div>
        <div className="absolute end-2 bottom-2 flex gap-1">
          <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
            Import
          </Button>
          <Button size="sm" variant="outline" onClick={exportFile}>
            Export .kicad_sch
          </Button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept=".kicad_sch,.kicad_sym"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void importFile(file);
            event.target.value = '';
          }}
        />
      </div>
    </div>
  );
}
