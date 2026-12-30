import { cn } from 'cn';
import { useEffect, useRef, useState } from 'react';
import {
  AppearanceStack,
  GraphicStylesPanel,
  SwatchesPanel,
} from '@/components/illustrator/AppearancePanel';
import { BrushesPanel } from '@/components/illustrator/BrushesPanel';
import { ColourPanel } from '@/components/illustrator/ColourPanel';
import { DataPanel } from '@/components/illustrator/DataPanel';
import { DrawingPanel } from '@/components/illustrator/DrawingPanel';
import { EffectsPanel } from '@/components/illustrator/EffectsPanel';
import { ExportPanel } from '@/components/illustrator/ExportPanel';
import { FilePanel } from '@/components/illustrator/FilePanel';
import { PaintPanel } from '@/components/illustrator/PaintPanel';
import { PathOpsPanel } from '@/components/illustrator/PathOpsPanel';
import { PrepressPanel } from '@/components/illustrator/PrepressPanel';
import { SelectionPanel } from '@/components/illustrator/SelectionPanel';
import { ShapesPanel } from '@/components/illustrator/ShapesPanel';
import { StructurePanel } from '@/components/illustrator/StructurePanel';
import { SymbolsPanel } from '@/components/illustrator/SymbolsPanel';
import { TransparencyPanel } from '@/components/illustrator/TransparencyPanel';
import { TypePanel } from '@/components/illustrator/TypePanel';
import { ViewPanel } from '@/components/illustrator/ViewPanel';
import { WorkspacePanel } from '@/components/illustrator/WorkspacePanel';
import { Button } from '@/components/ui/button';
import { allArtboardsBounds, zoomToFit } from '@/lib/illustrator/artboard-view';
import { normalizeDocument, solidPaint, type VectorDocument } from '@/lib/illustrator/model';
import { resolveVectorPanelCollapse } from '@/lib/illustrator/resolve-vector-panel-collapse';
import { zoomToSelection } from '@/lib/illustrator/selection-transform';
import { activeArtboard } from '@/lib/illustrator/structure';
import type { IllustratorCtx } from './illustrator-toolbar';

/** Right sidebar: tab strip, active panel and status footer.
 * Split from IllustratorPanel.tsx (ratchet god-file split). */
export function IllustratorSidebar({ ctx }: { ctx: IllustratorCtx }) {
  const {
    client,
    doc,
    setTool,
    selectedId,
    setSelectedId,
    selectedIds,
    setSelectedIds,
    anchorSelection,
    view,
    setView,
    backend,
    status,
    setStatus,
    savedId,
    sessionFlags,
    sidebarTab,
    setSidebarTab,
    tabOrder,
    setTabOrder,
    previousIds,
    clipboard,
    setClipboard,
    lastTransform,
    setLastTransform,
    currentBrushId,
    setCurrentBrushId,
    currentSymbolId,
    setCurrentSymbolId,
    symbolismTool,
    setSymbolismTool,
    symbolism,
    setSymbolism,
    warpTool,
    setWarpTool,
    warpBrush,
    setWarpBrush,
    drawingOptions,
    setDrawingOptions,
    drawingMode,
    setDrawingMode,
    setSimplifyGhost,
    paintOptions,
    setPaintOptions,
    paintSelection,
    penSession,
    curvatureSession,
    hoverPoint,
    canvasRef,
    listQuery,
    commit,
    selected,
    selection,
    selectOnly,
    selectMany,
    applyAppearance,
    applyNode,
    livePaintGroup,
    shaperGroup,
    paintServerError,
    makeLivePaintFromSelection,
    recolourPaintSelection,
    finishPen,
    finishCurvature,
    editSymbol,
    editGroup,
    placeSymbol,
    pathfinderOp,
    applyText,
    saveWith,
    openDocument,
    vectorPrefs,
  } = ctx;
  // User Interface preference: auto-collapse icon panels. Off (stock)
  // the sidebar is always open; on, clicking the active tab or away
  // from the sidebar collapses it to the tab strip.
  const [collapsed, setCollapsed] = useState(false);
  const autoCollapse = vectorPrefs.userInterface.autoCollapsePanels === true;
  const panelCollapsed = autoCollapse && collapsed;
  const sidebarRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!autoCollapse || panelCollapsed) return;
    const onPointerDown = (event: PointerEvent) => {
      if (sidebarRef.current?.contains(event.target as Node)) return;
      setCollapsed(
        resolveVectorPanelCollapse(
          vectorPrefs,
          { activeTab: sidebarTab, collapsed: panelCollapsed },
          { type: 'click-away' },
        ).collapsed,
      );
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [autoCollapse, panelCollapsed, sidebarTab, vectorPrefs]);
  return (
    <div
      ref={sidebarRef}
      className={`flex ${panelCollapsed ? 'w-24' : 'w-72'} shrink-0 flex-col border-s ${doc.viewPrefs.presentationMode ? 'hidden' : ''}`}
    >
      <div className="flex flex-wrap border-b">
        {(
          [
            ['file', 'File'],
            ['layers', 'Layers'],
            ['appearance', 'Appearance'],
            ['swatches', 'Swatches'],
            ['styles', 'Styles'],
            ['type', 'Type'],
            ['brushes', 'Brushes'],
            ['symbols', 'Symbols'],
            ['transparency', 'Transparency'],
            ['effects', 'Effects'],
            ['prepress', 'Prepress'],
            ['data', 'Trace & Data'],
            ['export', 'Export'],
            ['workspace', 'Workspace'],
            ['view', 'View'],
            ['select', 'Select'],
            ['shapes', 'Shapes'],
            ['drawing', 'Drawing'],
            ['paint', 'Paint'],
            ['path', 'Path'],
          ] as const
        )
          .slice()
          .sort((a, b) => {
            const ai = tabOrder.indexOf(a[0]);
            const bi = tabOrder.indexOf(b[0]);
            return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
          })
          .map(([id, label]) => (
            <Button
              variant="secondary"
              size="default"
              key={id}
              type="button"
              aria-pressed={sidebarTab === id}
              aria-expanded={sidebarTab === id && !panelCollapsed}
              className={cn(
                'min-w-0 flex-auto px-2 py-1.5 text-caption font-medium whitespace-nowrap',
                sidebarTab === id
                  ? 'bg-(--highlight-fill) text-(--highlight-foreground)'
                  : 'text-muted-foreground',
              )}
              onClick={() => {
                const next = resolveVectorPanelCollapse(
                  vectorPrefs,
                  { activeTab: sidebarTab, collapsed: panelCollapsed },
                  { type: 'tab-click', tab: id },
                );
                setSidebarTab(next.activeTab);
                setCollapsed(next.collapsed);
              }}
            >
              <span className="max-w-full truncate">{label}</span>
            </Button>
          ))}
      </div>
      {panelCollapsed ? null : sidebarTab !== 'layers' ? (
        <div className="min-h-0 flex-1 overflow-auto">
          {sidebarTab === 'file' && (
            <FilePanel
              doc={doc}
              session={{
                documentId: savedId,
                name: doc.name,
                format: 'ai',
                readOnly: sessionFlags.readOnly,
                isCopy: sessionFlags.isCopy,
                dirty: sessionFlags.dirty,
              }}
              savedDocs={(listQuery.data ?? []).map((row) => ({
                id: row.id,
                name: row.name,
                document: normalizeDocument(row.document),
                updatedAt: row.updatedAt,
              }))}
              onOpen={openDocument}
              onDoc={commit}
              onSave={(mode, options, name) => void saveWith(mode, options, name)}
              onStatus={setStatus}
            />
          )}
          {sidebarTab === 'appearance' &&
            (selected ? (
              <AppearanceStack
                doc={doc}
                node={selected}
                onAppearance={applyAppearance}
                onDoc={commit}
                onEditEffect={() => setSidebarTab('effects')}
              />
            ) : (
              <p className="p-3 text-sm text-muted-foreground">
                Select artwork to edit its appearance stack.
              </p>
            ))}
          {sidebarTab === 'swatches' && (
            <>
              <SwatchesPanel
                doc={doc}
                node={selected}
                onDoc={commit}
                onAppearance={applyAppearance}
                onStatus={setStatus}
              />
              <ColourPanel
                doc={doc}
                node={selected}
                onDoc={commit}
                onAppearance={applyAppearance}
                onStatus={setStatus}
              />
            </>
          )}
          {sidebarTab === 'type' && (
            <TypePanel
              doc={doc}
              node={selected?.kind === 'text' ? selected : null}
              selection={selection}
              onDoc={commit}
              onApplyText={applyText}
              onStatus={setStatus}
            />
          )}
          {sidebarTab === 'brushes' && (
            <BrushesPanel
              doc={doc}
              selection={selection}
              onDoc={commit}
              onStatus={setStatus}
              currentBrushId={currentBrushId}
              onCurrentBrush={setCurrentBrushId}
            />
          )}
          {sidebarTab === 'symbols' && (
            <SymbolsPanel
              doc={doc}
              selection={selection}
              onDoc={commit}
              onStatus={setStatus}
              onPlace={placeSymbol}
              onEditSymbol={editSymbol}
              symbolismTool={symbolismTool}
              onSymbolismTool={(tool) => {
                setSymbolismTool(tool);
                setTool('symbolism');
              }}
              symbolism={symbolism}
              onSymbolism={setSymbolism}
              currentSymbolId={currentSymbolId}
              onCurrentSymbol={setCurrentSymbolId}
            />
          )}
          {sidebarTab === 'transparency' && (
            <TransparencyPanel
              doc={doc}
              selection={selection}
              onDoc={commit}
              onStatus={setStatus}
              onEditGroup={editGroup}
            />
          )}
          {sidebarTab === 'effects' && (
            <EffectsPanel
              doc={doc}
              selection={selection}
              onDoc={commit}
              onStatus={setStatus}
              warpTool={warpTool}
              onWarpTool={setWarpTool}
              warpBrush={warpBrush}
              onWarpBrush={setWarpBrush}
              onActivateTool={(nextTool) => setTool(nextTool)}
            />
          )}
          {sidebarTab === 'prepress' && (
            <PrepressPanel doc={doc} onDoc={commit} onStatus={setStatus} selectedId={selectedId} />
          )}
          {sidebarTab === 'data' && (
            <DataPanel doc={doc} selection={selection} onDoc={commit} onStatus={setStatus} />
          )}
          {sidebarTab === 'export' && (
            <ExportPanel doc={doc} selection={selection} onDoc={commit} onStatus={setStatus} />
          )}
          {sidebarTab === 'workspace' && (
            <WorkspacePanel
              doc={doc}
              selection={selection}
              onStatus={setStatus}
              onPreset={(preset) => {
                setTabOrder(preset.sidebarTabs);
                const first = preset.sidebarTabs[0];
                if (first) setSidebarTab(first as typeof sidebarTab);
              }}
            />
          )}
          {sidebarTab === 'view' && (
            <ViewPanel
              doc={doc}
              selectedIds={selectedIds}
              cursor={hoverPoint}
              view={view}
              viewport={{
                width: canvasRef.current?.clientWidth ?? 900,
                height: canvasRef.current?.clientHeight ?? 600,
              }}
              onDoc={commit}
              onView={setView}
              onStatus={setStatus}
            />
          )}
          {sidebarTab === 'select' && (
            <SelectionPanel
              doc={doc}
              selection={selection}
              selectedIds={selectedIds}
              anchorCount={anchorSelection.length}
              previousIds={previousIds}
              clipboard={clipboard}
              lastTransform={lastTransform}
              onDoc={commit}
              onSelect={selectMany}
              onClipboard={setClipboard}
              onLastTransform={setLastTransform}
              onZoomSelection={() => {
                const canvas = canvasRef.current;
                const view2 = zoomToSelection(doc, selectedIds, {
                  width: canvas?.clientWidth ?? 900,
                  height: canvas?.clientHeight ?? 600,
                });
                if (view2) setView(view2);
              }}
              onStatus={setStatus}
            />
          )}
          {sidebarTab === 'shapes' && (
            <ShapesPanel doc={doc} selected={selected} commit={commit} select={selectOnly} />
          )}
          {sidebarTab === 'drawing' && (
            <DrawingPanel
              options={drawingOptions}
              onOptions={setDrawingOptions}
              mode={drawingMode}
              onMode={(mode) => {
                setDrawingMode(mode);
                setStatus(
                  mode === 'inside'
                    ? 'Draw Inside: new artwork clips to the selected object'
                    : mode === 'behind'
                      ? 'Draw Behind'
                      : 'Draw Normal',
                );
              }}
              hasContainer={Boolean(selected)}
              onFinishPath={() => {
                if (penSession) finishPen(false);
                if (curvatureSession) finishCurvature();
              }}
            />
          )}
          {sidebarTab === 'paint' && (
            <PaintPanel
              options={paintOptions}
              onOptions={setPaintOptions}
              hasSelection={selection.length > 0}
              livePaintGroupId={livePaintGroup?.id ?? null}
              shaperChildren={
                shaperGroup?.children.map((child) => ({ id: child.id, name: child.name })) ?? []
              }
              paintSelection={paintSelection}
              onMakeLivePaint={() => void makeLivePaintFromSelection()}
              onExpandLivePaint={() => {
                if (!livePaintGroup) return;
                void client.illustrator.livePaintExpand
                  .mutate({
                    document: doc as never,
                    groupId: livePaintGroup.id,
                    mergeSameFill: paintOptions.mergeSameFill,
                  })
                  .then((result) => {
                    commit(result.document as VectorDocument);
                    selectMany(result.nodeIds);
                    setStatus('Live Paint expanded');
                  })
                  .catch(paintServerError);
              }}
              onReleaseLivePaint={() => {
                if (!livePaintGroup) return;
                void client.illustrator.livePaintRelease
                  .mutate({ document: doc as never, groupId: livePaintGroup.id })
                  .then((result) => {
                    commit(result.document as VectorDocument);
                    selectMany(result.nodeIds);
                    setStatus('Live Paint released');
                  })
                  .catch(paintServerError);
              }}
              onGapChange={(gapSize, gap) => {
                if (!livePaintGroup) return;
                void client.illustrator.livePaintGap
                  .mutate({ document: doc as never, groupId: livePaintGroup.id, gapSize, gap })
                  .then((result) => {
                    commit(result.document as VectorDocument);
                    setStatus(`Live Paint gap: ${gapSize}`);
                  })
                  .catch(paintServerError);
              }}
              onRecolourSelection={() => void recolourPaintSelection()}
              onEditShaperChild={(childId, edit) => {
                if (!shaperGroup) return;
                void client.illustrator.shaperEdit
                  .mutate({
                    document: doc as never,
                    groupId: shaperGroup.id,
                    childId,
                    dx: edit.dx,
                    dy: edit.dy,
                    scale: edit.scale,
                    ...(edit.recolour ? { fill: solidPaint(paintOptions.fillColor) } : {}),
                  })
                  .then((result) => {
                    commit(result.document as VectorDocument);
                    setStatus('Shaper shape edited');
                  })
                  .catch(paintServerError);
              }}
            />
          )}
          {sidebarTab === 'path' && (
            <PathOpsPanel
              doc={doc}
              selection={selection}
              selected={selected}
              commit={commit}
              selectMany={selectMany}
              onStatus={setStatus}
              onPathfinder={(op, options) => void pathfinderOp(op, options)}
              onGhost={setSimplifyGhost}
            />
          )}
          {sidebarTab === 'styles' && (
            <GraphicStylesPanel
              doc={doc}
              node={selected}
              onDoc={commit}
              onNode={applyNode}
              onStatus={setStatus}
            />
          )}
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-auto">
          <StructurePanel
            doc={doc}
            selection={selection}
            selectedIds={selectedIds}
            onDoc={commit}
            onSelect={(id, shift) => {
              if (!id) return selectOnly(null);
              if (shift) {
                setSelectedIds((ids) =>
                  ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id],
                );
                setSelectedId(id);
              } else selectOnly(id);
            }}
            onStatus={setStatus}
            onZoom={(mode) => {
              const canvas = canvasRef.current;
              const viewport = {
                width: canvas?.clientWidth ?? 900,
                height: canvas?.clientHeight ?? 600,
              };
              if (mode === 'actual') setView((v) => ({ ...v, scale: 1 }));
              else if (mode === 'fit-all') setView(zoomToFit(allArtboardsBounds(doc), viewport));
              else setView(zoomToFit(activeArtboard(doc), viewport));
            }}
          />
        </div>
      )}
      {!panelCollapsed && (
        <div className="min-w-0 border-t p-2 text-xs break-words text-muted-foreground">
          {selected ? `${selected.name} · ${selected.kind}` : 'Nothing selected'} · {backend}
          {sessionFlags.dirty ? ' • unsaved' : ''}
          {sessionFlags.readOnly ? ' • read-only' : ''}
          {status && <div>{status}</div>}
        </div>
      )}
    </div>
  );
}
