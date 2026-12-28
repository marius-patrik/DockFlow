import {
  BaseEdge,
  EdgeLabelRenderer,
  type EdgeProps,
  getBezierPath,
  getSmoothStepPath,
  getStraightPath,
} from '@xyflow/react';
import { useContext, useEffect, useState } from 'react';
import { type DEdge, EditorContext } from './diagram-types';

export function DiagramEdgeView(props: EdgeProps<DEdge>) {
  const editor = useContext(EditorContext);
  const {
    id,
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    markerStart,
    markerEnd,
    style,
    selected,
    data,
  } = props;
  const routing = data?.routing ?? 'bezier';
  const [path, labelX, labelY] =
    routing === 'straight'
      ? getStraightPath({ sourceX, sourceY, targetX, targetY })
      : routing === 'step'
        ? getSmoothStepPath({
            sourceX,
            sourceY,
            targetX,
            targetY,
            sourcePosition,
            targetPosition,
            borderRadius: 0,
          })
        : routing === 'smoothstep'
          ? getSmoothStepPath({
              sourceX,
              sourceY,
              targetX,
              targetY,
              sourcePosition,
              targetPosition,
              borderRadius: 12,
            })
          : getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition });
  const editing = editor.editingEdgeId === id;
  const [draft, setDraft] = useState(data?.label ?? '');
  useEffect(() => {
    if (editing) setDraft(data?.label ?? '');
  }, [editing, data?.label]);

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        {...(markerStart !== undefined ? { markerStart } : {})}
        {...(markerEnd !== undefined ? { markerEnd } : {})}
        interactionWidth={24}
        style={{
          ...style,
          stroke: selected ? 'var(--ring)' : style?.stroke,
          strokeWidth: selected ? 2.5 : style?.strokeWidth,
        }}
      />
      {(data?.label || editing) && (
        <EdgeLabelRenderer>
          {/* biome-ignore lint/a11y/noStaticElementInteractions: double-click to edit label; keyboard path is the inspector */}
          <div
            className="nodrag nopan absolute"
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              pointerEvents: 'all',
            }}
            onDoubleClick={(event) => {
              event.stopPropagation();
              editor.setEditingEdgeId(id);
            }}
          >
            {editing ? (
              <input
                ref={(element) => {
                  if (element && document.activeElement !== element) element.focus();
                }}
                aria-label="Edge label"
                className="w-28 rounded border border-ring bg-background px-1 py-0.5 text-center text-xs outline-none"
                value={draft}
                onFocus={(event) => event.currentTarget.select()}
                onChange={(event) => setDraft(event.target.value)}
                onBlur={() => editor.commitEdgeLabel(id, draft)}
                onKeyDown={(event) => {
                  event.stopPropagation();
                  if (event.key === 'Enter') editor.commitEdgeLabel(id, draft);
                  else if (event.key === 'Escape') editor.setEditingEdgeId(null);
                }}
              />
            ) : (
              <span className="rounded bg-background/85 px-1.5 py-0.5 text-xs text-foreground">
                {data?.label}
              </span>
            )}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
