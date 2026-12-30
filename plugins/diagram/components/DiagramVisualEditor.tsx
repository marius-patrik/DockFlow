import '@xyflow/react/dist/style.css';
import { X } from '@dockflow/lib/components/AnimatedIcon';
import { Button } from '@dockflow/lib/components/ui/button';
import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  reconnectEdge,
  ViewportPortal,
} from '@xyflow/react';
import { useTranslation } from 'react-i18next';
import { X } from '@/components/AnimatedIcon';
import { absolutePosition } from '@/components/diagram/absolute-position';
import { DiagramCursorLayer } from '@/components/diagram/DiagramCursorLayer';
import { DiagramEdgeView } from '@/components/diagram/DiagramEdgeView';
import { DiagramNodeView } from '@/components/diagram/DiagramNodeView';
import { Palette } from '@/components/diagram/diagram-palette';
import { type DEdge, type DNode, EditorContext } from '@/components/diagram/diagram-types';
import { DIAGRAM_VISUAL_CSS } from '@/components/diagram/diagram-visual-css';
import { Inspector } from '@/components/diagram/Inspector';
import { marker } from '@/components/diagram/marker';
import { Button } from '@/components/ui/button';
import type { DiagramVisualEditorProps } from './DiagramVisualEditor/use-diagram-visual-editor';
import { useDiagramVisualEditor } from './DiagramVisualEditor/use-diagram-visual-editor';
import { absolutePosition } from './diagram/absolute-position';
import { DiagramCursorLayer } from './diagram/DiagramCursorLayer';
import { DiagramEdgeView } from './diagram/DiagramEdgeView';
import { DiagramNodeView } from './diagram/DiagramNodeView';
import { type DEdge, type DNode, EditorContext } from './diagram/diagram-types';
import { DIAGRAM_VISUAL_CSS } from './diagram/diagram-visual-css';
import { Inspector } from './diagram/Inspector';
import { marker } from './diagram/marker';
import { Palette } from './diagram/Palette';

export type { DiagramVisualEditorProps } from './DiagramVisualEditor/use-diagram-visual-editor';

/**
 * Interactive-first Diagram editor (React Flow), lazy-loaded by FlowPanel so
 * neither React Flow nor its CSS is on the panel-open path.
 *
 * Sync contract: FlowPanel owns the persisted Mermaid code. This editor is
 * seeded with the parsed visual model and only calls `onModelChange` after a
 * real user edit (never on mount), so opening a diagram visually cannot
 * rewrite its code. FlowPanel regenerates Mermaid from the model on change.
 */

const nodeTypes = { diagram: DiagramNodeView };

const DIAGRAM_GRID_DOT_SIZE = 1;

const edgeTypes = { diagram: DiagramEdgeView };

export function DiagramVisualEditor(props: DiagramVisualEditorProps) {
  return (
    <ReactFlowProvider>
      <DiagramVisualEditorInner {...props} />
    </ReactFlowProvider>
  );
}
function DiagramVisualEditorInner({
  model: initialModel,
  warnings,
  onModelChange,
  registerFlush,
  onOpenCode,
  documentKey,
  peerName,
}: DiagramVisualEditorProps) {
  const { t } = useTranslation();
  const core = useDiagramVisualEditor({
    model: initialModel,
    warnings,
    onModelChange,
    registerFlush,
    onOpenCode,
  });
  const {
    nodes,
    setNodes,
    onNodesChangeBase,
    edges,
    onEdgesChangeBase,
    direction,
    setDirection,
    prefs,
    setPrefs,
    setEditingNodeId,
    setEditingEdgeId,
    warningsDismissed,
    setWarningsDismissed,
    wrapperRef,
    nodesRef,
    edgesRef,
    currentModel,
    commit,
    commitSoon,
    flush,
    mutate,
    selectedNodes,
    addNode,
    deleteByIds,
    deleteSelection,
    duplicateSelection,
    groupSelection,
    ungroupSelection,
    alignSelection,
    autoLayout,
    updateNodeData,
    updateEdgeData,
    editorContext,
    onKeyDown,
    onDrop,
    onNodeDrag,
    clearSnapGuides,
    snapGuides,
    statusKey,
    singleNode,
    singleEdge,
  } = core;
  return (
    <EditorContext.Provider value={editorContext}>
      <div className="flex h-full min-h-0">
        <Palette
          prefs={prefs}
          onPrefsChange={setPrefs}
          onAdd={(shape) => addNode(shape)}
          onOpenCode={onOpenCode}
        />
        <div
          ref={wrapperRef}
          data-diagram-cursor-root="true"
          className="diagram-visual relative min-w-0 flex-1 outline-none"
          // Canvas keyboard shortcuts (copy/paste/nudge): click/programmatic
          // focus target; tab order enters via palette/nodes/controls and
          // keys bubble to this application region.
          tabIndex={-1}
          role="application"
          aria-label={t('a11y.diagramCanvas')}
          aria-describedby="diagram-canvas-summary"
          onKeyDown={onKeyDown}
          onDrop={onDrop}
          onDragOver={(event) => event.preventDefault()}
        >
          <span id="diagram-canvas-summary" className="sr-only">
            {t('a11y.diagramSummary', {
              nodes: nodes.length,
              edges: edges.length,
              selected: selectedNodes.length,
            })}
          </span>
          <style>{DIAGRAM_VISUAL_CSS}</style>
          <ReactFlow<DNode, DEdge>
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onNodesChange={(changes) => {
              onNodesChangeBase(changes);
              if (changes.toArray().some((change) => change.type !== 'select')) commitSoon();
            }}
            onEdgesChange={(changes) => {
              onEdgesChangeBase(changes);
              if (changes.toArray().some((change) => change.type !== 'select')) commitSoon();
            }}
            onConnect={(connection) => {
              if (!connection.source || !connection.target) return;
              const edge: DEdge = {
                id: `e-${connection.source}-${connection.target}-${Math.random().toString(36).slice(2, 7)}`,
                type: 'diagram',
                source: connection.source,
                target: connection.target,
                sourceHandle: connection.sourceHandle,
                targetHandle: connection.targetHandle,
                reconnectable: true,
                interactionWidth: 24,
                markerEnd: marker('arrow'),
                style: { stroke: 'var(--muted-foreground)', strokeWidth: 1.5 },
                data: { line: 'solid', arrow: 'arrow', routing: 'bezier' },
              };
              mutate(nodesRef.current, [...edgesRef.current, edge]);
            }}
            onReconnect={(oldEdge, connection) => {
              const nextEdges = reconnectEdge(oldEdge, connection, edgesRef.current) as DEdge[];
              mutate(nodesRef.current, nextEdges);
            }}
            onNodeDrag={onNodeDrag}
            onNodeDragStop={(_event, dragged) => {
              clearSnapGuides();
              reparentOnDragStop(dragged);
              flush();
            }}
            onSelectionDragStop={() => flush()}
            onNodeDoubleClick={(_event, node) => setEditingNodeId(node.id)}
            onEdgeDoubleClick={(_event, edge) => setEditingEdgeId(edge.id)}
            onBeforeDelete={async ({ nodes: deletingNodes, edges: deletingEdges }) => {
              // Deleting a group keeps its children: do it ourselves instead
              // of React Flow's default (which removes descendants too).
              const deletingIds = new Set(deletingNodes.map((node) => node.id));
              const orphaned = nodesRef.current.some(
                (node) =>
                  node.parentId && deletingIds.has(node.parentId) && !deletingIds.has(node.id),
              );
              if (!orphaned) return true;
              deleteByIds(deletingIds, new Set(deletingEdges.map((edge) => edge.id)));
              return false;
            }}
            connectionMode={ConnectionMode.Loose}
            deleteKeyCode={['Backspace', 'Delete']}
            multiSelectionKeyCode={['Shift', 'Meta', 'Control']}
            snapToGrid={prefs.snap}
            snapGrid={[16, 16]}
            fitView
            fitViewOptions={{ padding: 0.15, maxZoom: 1.25 }}
            minZoom={0.1}
            maxZoom={4}
          >
            {prefs.grid && (
              <Background variant={BackgroundVariant.Dots} gap={16} size={DIAGRAM_GRID_DOT_SIZE} />
            )}
            <Controls showInteractive={false} />
            {/* No minimap on an empty canvas: it renders as a blank grey block. */}
            {prefs.minimap && nodes.length > 0 && (
              <MiniMap
                pannable
                zoomable
                nodeColor={(node) =>
                  (node as DNode).data.fill ??
                  ((node as DNode).data.shape === 'group'
                    ? 'var(--muted)'
                    : 'var(--muted-foreground)')
                }
                maskColor="color-mix(in oklch, var(--background) 70%, transparent)"
              />
            )}
            <DiagramCursorLayer
              documentKey={documentKey ?? 'diagram'}
              peerName={peerName ?? 'Editor'}
            />
            {snapGuides.length > 0 ? (
              <ViewportPortal>
                {snapGuides.map((guide) => (
                  <div
                    key={`${guide.axis}:${guide.position}`}
                    aria-hidden="true"
                    className="pointer-events-none absolute bg-ring"
                    style={
                      guide.axis === 'x'
                        ? { left: guide.position, top: -10000, width: 1, height: 20000 }
                        : { top: guide.position, left: -10000, height: 1, width: 20000 }
                    }
                  />
                ))}
              </ViewportPortal>
            ) : null}
          </ReactFlow>
          {statusKey ? (
            <div
              role="status"
              className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-(--popover-radius) border bg-background/90 px-2.5 py-1.5 text-xs shadow-(--popover-shadow) backdrop-blur"
            >
              {t(statusKey)}
            </div>
          ) : null}
          {nodes.length === 0 && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <p className="max-w-xs text-center text-sm text-muted-foreground">
                Add a shape from the palette (click or drag), then drag between the dots on a shape
                to connect it. Double-click to rename.
              </p>
            </div>
          )}
          {warnings.length > 0 && !warningsDismissed && (
            <div className="absolute top-2 left-1/2 w-[min(560px,90%)] -translate-x-1/2 rounded-lg border border-border bg-popover p-3 text-sm shadow-(--popover-shadow)">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {warnings.length} line(s) can&apos;t be edited visually
                  </p>
                  <p className="mt-0.5 text-muted-foreground">
                    They are preserved verbatim in the code when you edit here. Your original code
                    is untouched until your first visual edit.
                  </p>
                  <p className="mt-1 truncate font-mono text-xs text-muted-foreground">
                    {warnings[0]}
                  </p>
                </div>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label="Dismiss"
                  onClick={() => setWarningsDismissed(true)}
                >
                  <X className="size-4" />
                </Button>
              </div>
            </div>
          )}
        </div>
        <Inspector
          nodeCount={nodes.length}
          edgeCount={edges.length}
          prefs={prefs}
          onPrefsChange={setPrefs}
          direction={direction}
          onDirectionChange={(next) => {
            setDirection(next);
            commit(currentModel(nodesRef.current, edgesRef.current, next));
          }}
          onAutoLayout={autoLayout}
          singleNode={singleNode}
          singleEdge={singleEdge}
          selectedCount={selectedNodes.length}
          onNodeData={updateNodeData}
          onEdgeData={updateEdgeData}
          onAlign={alignSelection}
          onGroup={groupSelection}
          onUngroup={ungroupSelection}
          onDuplicate={duplicateSelection}
          onDelete={deleteSelection}
        />
      </div>
    </EditorContext.Provider>
  );

  function reparentOnDragStop(dragged: DNode) {
    if (dragged.data.shape === 'group') return;
    const all = nodesRef.current;
    const absolute = absolutePosition(dragged, all);
    const center = {
      x: absolute.x + (dragged.width ?? 140) / 2,
      y: absolute.y + (dragged.height ?? 52) / 2,
    };
    const descendants = new Set<string>();
    let grew = true;
    while (grew) {
      grew = false;
      for (const node of all) {
        if (
          node.parentId &&
          (node.parentId === dragged.id || descendants.has(node.parentId)) &&
          !descendants.has(node.id)
        ) {
          descendants.add(node.id);
          grew = true;
        }
      }
    }
    const containing = all
      .filter(
        (node) =>
          node.data.shape === 'group' && node.id !== dragged.id && !descendants.has(node.id),
      )
      .filter((group) => {
        const groupAbsolute = absolutePosition(group, all);
        return (
          center.x >= groupAbsolute.x &&
          center.x <= groupAbsolute.x + (group.width ?? 0) &&
          center.y >= groupAbsolute.y &&
          center.y <= groupAbsolute.y + (group.height ?? 0)
        );
      })
      .sort((a, b) => (a.width ?? 0) * (a.height ?? 0) - (b.width ?? 0) * (b.height ?? 0))[0];
    const nextParentId = containing?.id;
    if (nextParentId === dragged.parentId) return;
    const parentAbsolute = containing ? absolutePosition(containing, all) : { x: 0, y: 0 };
    const nextNodes = all.map((node) => {
      if (node.id !== dragged.id) return node;
      const { parentId: _previousParentId, ...rest } = node;
      return {
        ...rest,
        ...(nextParentId ? { parentId: nextParentId } : {}),
        position: { x: absolute.x - parentAbsolute.x, y: absolute.y - parentAbsolute.y },
      };
    });
    // Parent must precede children.
    nextNodes.sort((a, b) => {
      const depthOf = (node: DNode): number => {
        let value = 0;
        let parentId = node.parentId;
        while (parentId) {
          value += 1;
          parentId = nextNodes.find((candidate) => candidate.id === parentId)?.parentId;
        }
        return value;
      };
      return depthOf(a) - depthOf(b);
    });
    setNodes(nextNodes);
    nodesRef.current = nextNodes;
  }
}
