import { PanelSidebar } from '@dockflow/lib/components/PanelSidebar';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { ctxAttrs } from '@dockflow/lib/context-target';
import { instantiateFootprint, netName, parseBoard } from '../../functions/board';
import { cycleSelection } from '../../functions/customisation';
import {
  placeVia,
  routePath,
  routingCollisions,
  shoveTracks,
  tracksFromPath,
  walkAroundPath,
} from '@dockflow/plugin-pcb/functions/routing';
import { newUuid } from '@dockflow/plugin-pcb/functions/schematic';
import { BoardNavigationSection } from '@/components/kicad/BoardNavigationSection';
import { BoardSetupSection } from '@/components/kicad/BoardSetupSection';
import { BoardSidebarLists } from '@/components/kicad/BoardSidebarLists';
import { GraphicsSection } from '@/components/kicad/GraphicsSection';
import { PlacementDepthSection } from '@/components/kicad/PlacementDepthSection';
import { PlacementSection } from '@/components/kicad/PlacementSection';
import { RoutingSection } from '@/components/kicad/RoutingSection';
import { ZonesSection } from '@/components/kicad/ZonesSection';
import { PanelSidebar } from '@/components/PanelSidebar';
import { PanelEmpty } from '@/components/PanelStates';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ctxAttrs } from '@/lib/context-target';
import { instantiateFootprint, netName, parseBoard } from '@/lib/kicad/board';
import { cycleSelection } from '@/lib/kicad/customisation';
import { dragFootprintTo } from '@/lib/kicad/placement';
import {
  deleteRoutingItems,
  placeVia,
  routePath,
  routingCollisions,
  shoveTracks,
  trackChain,
  tracksFromPath,
  walkAroundPath,
} from '@/lib/kicad/routing';
import { newUuid } from '@/lib/kicad/schematic';
} from '../../functions/routing';
import { newUuid } from '../../functions/schematic';
import { getPcbHost } from '../pcb-host/get-pcb-host';
import { BoardNavigationSection } from './BoardNavigationSection';
import { BoardSetupSection } from './BoardSetupSection';
import { BoardSidebarLists } from './BoardSidebarLists';
import { GraphicsSection } from './GraphicsSection';
import { PlacementDepthSection } from './PlacementDepthSection';
import { PlacementSection } from './PlacementSection';
import { RoutingSection } from './RoutingSection';
import { useBoardEditorCanvas } from './use-board-editor-canvas';
import { useBoardEditorCommands } from './use-board-editor-commands';
import { type BoardEditorProps, useBoardEditorState } from './use-board-editor-state';
import { ZonesSection } from './ZonesSection';

/**
 * PCB layout editor (slice 2): placement, 45° routing with vias, zones,
 * Edge.Cuts outline, layer appearance, ratsnest and DRC — over the native
 * .kicad_pcb model. Tools live in the global toolbar.
 */
export function BoardEditor(props: BoardEditorProps) {
  const PanelEmpty = getPcbHost().panelEmpty;
  const state = useBoardEditorState(props);
  useBoardEditorCommands(state);
  const { toBoard, padAt, footprintAt, trackAt, viaAt, finishZone } = useBoardEditorCanvas(state);
  const {
    board,
    onChange,
    onUpdateFromSchematic,
    onCrossProbeSchematic,
    onEditFootprint,
    preferences,
    announcement,
    setAnnouncement,
    tool,
    setTool,
    activeLayer,
    setActiveLayer,
    hidden,
    setHidden,
    selected,
    setSelected,
    selectedSet,
    setSelectedSet,
    highlightNet,
    setHighlightNet,
    routeStart,
    setRouteStart,
    routeNet,
    setRouteNet,
    cornerMode,
    setCornerMode,
    routerMode,
    setRouterMode,
    viaType,
    setViaType,
    routeWidth,
    setRouteWidth,
    viaSize,
    setViaSize,
    diffPairSize,
    setDiffPairSize,
    snapToPads,
    setSnapToPads,
    optimize,
    setOptimize,
    removeRedundant,
    setRemoveRedundant,
    netColour,
    setNetColour,
    isolatedNet,
    setIsolatedNet,
    setZonePoints,
    placing,
    setPlacing,
    setCursor,
    view,
    setView,
    canvasRef,
    fileRef,
    dragRef,
    panRef,
    setup,
    showHalos,
    setShowHalos,
    copper,
    nest,
    drc,
    selectedFootprint,
    patch,
    applySetup,
    exportFile,
  } = state;
  return (
    <div className="flex h-full min-h-0">
      <PanelSidebar
        id="kicad-board"
        side="left"
        defaultWidth={224}
        className="flex flex-col gap-2 overflow-y-auto border-e p-2"
      >
        <BoardSidebarLists
          board={board}
          copper={copper}
          hidden={hidden}
          onToggleLayer={(layer) =>
            setHidden((cur) => {
              const next = new Set(cur);
              if (next.has(layer)) next.delete(layer);
              else next.add(layer);
              return next;
            })
          }
          activeLayer={activeLayer}
          onActiveLayer={setActiveLayer}
          placing={placing}
          onPlacing={setPlacing}
          highlightNet={highlightNet}
          onHighlightNet={(netId, netName) => {
            setHighlightNet(netId);
            setRouteNet(netName);
          }}
          nest={nest}
        />
        <PlacementSection
          board={board}
          selectedUuids={selectedSet.length > 0 ? selectedSet : selected ? [selected] : []}
          onChange={onChange}
          onSelect={(uuids) => {
            setSelectedSet(uuids);
            setSelected(uuids[0] ?? null);
          }}
        />
        <PlacementDepthSection
          board={board}
          setup={setup}
          selectedUuids={selectedSet.length > 0 ? selectedSet : selected ? [selected] : []}
          showHalos={showHalos}
          onShowHalos={setShowHalos}
          onChange={onChange}
          onSelect={(uuids) => {
            setSelectedSet(uuids);
            setSelected(uuids[0] ?? null);
          }}
          onEditFootprint={onEditFootprint}
        />
        <RoutingSection
          board={board}
          setup={setup}
          highlightNet={highlightNet}
          selectedFootprintUuid={selected}
          cornerMode={cornerMode}
          onCornerMode={setCornerMode}
          routerMode={routerMode}
          onRouterMode={setRouterMode}
          viaType={viaType}
          onViaType={setViaType}
          routeWidth={routeWidth}
          onRouteWidth={setRouteWidth}
          viaSize={viaSize}
          onViaSize={setViaSize}
          diffPairSize={diffPairSize}
          onDiffPairSize={setDiffPairSize}
          snapToPads={snapToPads}
          onSnapToPads={setSnapToPads}
          optimize={optimize}
          onOptimize={setOptimize}
          removeRedundant={removeRedundant}
          onRemoveRedundant={setRemoveRedundant}
          netColour={netColour}
          onNetColour={setNetColour}
          isolatedNet={isolatedNet}
          onIsolatedNet={setIsolatedNet}
          onChange={onChange}
        />
        <ZonesSection board={board} setup={setup} onChange={onChange} />
        <GraphicsSection board={board} onChange={onChange} />
        <BoardNavigationSection
          board={board}
          selectedUuid={selected}
          highlightNet={highlightNet}
          onSelect={setSelected}
          onHighlightNet={setHighlightNet}
          onJump={setView}
        />
        <BoardSetupSection
          board={board}
          setup={setup}
          onSetup={applySetup}
          hidden={hidden}
          onHidden={setHidden}
        />
        {selectedFootprint && onCrossProbeSchematic && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onCrossProbeSchematic(selectedFootprint.reference)}
          >
            Highlight {selectedFootprint.reference} in schematic
          </Button>
        )}
        <div className="border-t pt-2 text-xs text-muted-foreground">
          <p>
            {board.footprints.length} footprints · {board.tracks.length} tracks ·{' '}
            {board.vias.length} vias
          </p>
          {drc.slice(0, 6).map((marker) => (
            <Button
              variant="destructive"
              size="default"
              key={`${marker.rule}-${marker.message}`}
              type="button"
              className="block text-start text-destructive"
              onClick={() =>
                marker.x !== undefined &&
                setView((v) => ({
                  ...v,
                  x: 200 - (marker.x as number) * v.scale,
                  y: 200 - (marker.y as number) * v.scale,
                }))
              }
            >
              {marker.message}
            </Button>
          ))}
        </div>
      </PanelSidebar>
      <div className="relative min-w-0 flex-1 overflow-hidden">
        <div className="sr-only" role="status" aria-live="polite">
          {announcement}
        </div>
        <canvas
          ref={canvasRef}
          tabIndex={0}
          aria-label={`PCB canvas. ${board.footprints.length} footprints, ${board.tracks.length} tracks. Tab cycles footprints, R rotates, F flips, Delete removes.`}
          {...ctxAttrs('kicad-board-canvas', { label: 'PCB canvas' })}
          className="h-full w-full touch-none focus-visible:outline-(length:--ring-width) focus-visible:outline-offset-[-2px]"
          style={{
            cursor:
              preferences.cursor === 'arrow'
                ? 'default'
                : preferences.cursor === 'dot'
                  ? 'cell'
                  : 'crosshair',
          }}
          onKeyDown={(event) => {
            if (event.key === 'Tab') {
              event.preventDefault();
              setSelected(cycleSelection(board.footprints, selected, event.shiftKey ? -1 : 1));
            } else if (event.key === 'Escape') {
              setSelected(null);
              setTool('select');
            }
          }}
          onWheel={(event) => {
            if (preferences.wheelAction === 'pan') {
              setView((v) => ({ ...v, x: v.x - event.deltaX, y: v.y - event.deltaY }));
            } else {
              setView((v) => ({
                ...v,
                scale: Math.min(40, Math.max(1.5, v.scale * (event.deltaY < 0 ? 1.1 : 0.9))),
              }));
            }
          }}
          onPointerMove={(event) => {
            const point = toBoard(event);
            setCursor(point);
            if (panRef.current)
              setView((v) => ({
                ...v,
                x:
                  (panRef.current?.viewX ?? view.x) +
                  event.clientX -
                  (panRef.current?.x ?? event.clientX),
                y:
                  (panRef.current?.viewY ?? view.y) +
                  event.clientY -
                  (panRef.current?.y ?? event.clientY),
              }));
            if (dragRef.current) {
              const { uuid, dx, dy } = dragRef.current;
              // Connected-track drag: coincident same-net/layer track
              // endpoints follow the footprint; locked tracks stay and
              // are announced instead of silently disconnecting.
              const result = dragFootprintTo(board, uuid, point[0] - dx, point[1] - dy);
              onChange(result.board);
              if (result.skippedLockedTracks.length > 0)
                setAnnouncement(`${result.skippedLockedTracks.length} locked track(s) left behind`);
            }
          }}
          onPointerDown={(event) => {
            const point = toBoard(event);
            if (event.button === 1 || event.altKey) {
              panRef.current = { x: event.clientX, y: event.clientY, viewX: view.x, viewY: view.y };
              return;
            }
            if (placing) {
              const prefix = placing.split(':')[1]?.[0] ?? 'U';
              const used = new Set(board.footprints.map((fp) => fp.reference));
              let index = 1;
              while (used.has(`${prefix}${index}`)) index++;
              patch((b) => ({
                ...b,
                footprints: [
                  ...b.footprints,
                  instantiateFootprint(placing, `${prefix}${index}`, '', point[0], point[1]),
                ],
              }));
              if (!event.shiftKey) setPlacing(null);
              return;
            }
            if (tool === 'route') {
              const hit = padAt(point[0], point[1]);
              const at: [number, number] = hit ? [hit.x, hit.y] : point;
              if (!routeStart) {
                setRouteStart(at);
                if (hit) {
                  setHighlightNet(hit.pad.netId);
                  setRouteNet(netName(board, hit.pad.netId));
                }
              } else {
                const netId = hit?.pad.netId ?? highlightNet ?? 0;
                const points =
                  routerMode === 'walk-around'
                    ? walkAroundPath(
                        board,
                        routeStart,
                        at,
                        routeWidth,
                        activeLayer,
                        netId,
                        board.setup.clearance,
                      )
                    : routePath(routeStart, at, cornerMode, false);
                const collisions = routingCollisions(
                  board,
                  points,
                  routeWidth,
                  activeLayer,
                  netId,
                  board.setup.clearance,
                );
                const base =
                  routerMode === 'shove'
                    ? shoveTracks(
                        board,
                        points,
                        routeWidth,
                        activeLayer,
                        netId,
                        board.setup.clearance,
                      ).board
                    : board;
                onChange({
                  ...base,
                  tracks: [
                    ...base.tracks,
                    ...tracksFromPath(points, routeWidth, activeLayer, netId),
                  ],
                });
                setAnnouncement(
                  collisions.length > 0
                    ? `Route placed with ${collisions.length} clearance collision(s)`
                    : 'Route placed',
                );
                setRouteStart(event.shiftKey ? at : null);
              }
              return;
            }
            if (tool === 'via') {
              const otherLayer = activeLayer === 'B.Cu' ? 'F.Cu' : 'B.Cu';
              const placed = placeVia(
                board,
                point,
                highlightNet ?? 0,
                viaType,
                activeLayer,
                otherLayer,
                setup,
              );
              if (placed.valid) onChange(placed.board);
              setAnnouncement(
                placed.valid ? `${viaType} via placed` : (placed.reason ?? 'Via refused'),
              );
              return;
            }
            if (tool === 'zone') {
              if (event.detail === 2) finishZone();
              else setZonePoints((cur) => [...cur, point]);
              return;
            }
            if (tool === 'outline') {
              if (!routeStart) setRouteStart(point);
              else {
                patch((b) => ({
                  ...b,
                  graphics: [
                    ...b.graphics,
                    {
                      uuid: newUuid(),
                      kind: 'rect' as const,
                      layer: 'Edge.Cuts',
                      start: routeStart,
                      end: point,
                      width: 0.1,
                    },
                  ],
                }));
                setRouteStart(null);
              }
              return;
            }
            const hit = footprintAt(point[0], point[1]);
            // Track/via picking: copper directly under the cursor beats the
            // footprint courtyard; near-miss tolerance only applies where
            // no footprint is hit, so footprint drag stays predictable.
            const viaHit = viaAt(point[0], point[1]);
            const trackHit = trackAt(point[0], point[1]);
            const routingHit =
              viaHit?.onCopper || (viaHit && !hit)
                ? { kind: 'via' as const, uuid: viaHit.via.uuid, locked: viaHit.via.locked }
                : trackHit?.onCopper || (trackHit && !hit)
                  ? {
                      kind: 'track' as const,
                      uuid: trackHit.track.uuid,
                      locked: trackHit.track.locked,
                    }
                  : null;
            if (tool === 'delete') {
              if (routingHit) {
                const uuids =
                  event.shiftKey && routingHit.kind === 'track'
                    ? trackChain(board, routingHit.uuid).map((t) => t.uuid)
                    : [routingHit.uuid];
                const result = deleteRoutingItems(board, uuids);
                onChange(result.board);
                setSelected(null);
                setSelectedSet([]);
                setAnnouncement(
                  result.lockedKept.length > 0
                    ? `Deleted ${result.removedTracks + result.removedVias} item(s); ${result.lockedKept.length} locked item(s) kept`
                    : `Deleted ${result.removedTracks + result.removedVias} routing item(s)`,
                );
                return;
              }
              if (hit && !hit.locked) {
                setSelected(hit.uuid);
                patch((b) => ({
                  ...b,
                  footprints: b.footprints.filter((fp) => fp.uuid !== hit.uuid),
                }));
                setSelected(null);
              }
              return;
            }
            if (routingHit) {
              // Shift-click a track selects its whole connected chain.
              const chain =
                event.shiftKey && routingHit.kind === 'track'
                  ? trackChain(board, routingHit.uuid).map((t) => t.uuid)
                  : [routingHit.uuid];
              setSelected(routingHit.uuid);
              setSelectedSet(chain);
              setAnnouncement(
                chain.length > 1
                  ? `Selected track chain (${chain.length} segments)`
                  : `Selected ${routingHit.kind}`,
              );
              return;
            }
            if (hit && event.shiftKey) {
              setSelectedSet((cur) =>
                cur.includes(hit.uuid)
                  ? cur.filter((uuid) => uuid !== hit.uuid)
                  : [...cur, hit.uuid],
              );
              setSelected(hit.uuid);
              return;
            }
            setSelected(hit?.uuid ?? null);
            setSelectedSet(hit ? [hit.uuid] : []);
            if (hit && !hit.locked) {
              dragRef.current = { uuid: hit.uuid, dx: point[0] - hit.x, dy: point[1] - hit.y };
              event.currentTarget.setPointerCapture(event.pointerId);
            }
          }}
          onPointerUp={() => {
            dragRef.current = null;
            panRef.current = null;
          }}
          onDoubleClick={() => {
            if (tool === 'zone') finishZone();
          }}
        />
        {board.footprints.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <PanelEmpty
              kind="nothing-yet"
              title="PCB layout"
              description="Update PCB from schematic (File menu) to import footprints with nets, or place footprints from the library. Route tracks pad to pad; ratsnest and DRC update live."
            >
              <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2">
                <Button size="sm" onClick={() => setTool('outline')}>
                  Draw board outline
                </Button>
                <Button size="sm" variant="outline" onClick={() => setTool('select')}>
                  Select tool
                </Button>
              </div>
            </PanelEmpty>
          </div>
        )}
        <div className="absolute end-2 bottom-2 flex items-center gap-1">
          <Input
            value={routeNet}
            onChange={(e) => setRouteNet(e.target.value)}
            placeholder="Net"
            aria-label="Route net"
            className="h-8 w-28"
          />
          <Button size="sm" variant="outline" onClick={onUpdateFromSchematic}>
            Update from schematic
          </Button>
          <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
            Import
          </Button>
          <Button size="sm" variant="outline" onClick={() => void exportFile()}>
            Export .kicad_pcb
          </Button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept=".kicad_pcb"
          className="hidden"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            if (file) onChange(parseBoard(await file.text()));
            event.target.value = '';
          }}
        />
      </div>
    </div>
  );
}
