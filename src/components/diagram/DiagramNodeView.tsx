import { Handle, type NodeProps, NodeResizer } from '@xyflow/react';
import { cn } from 'cn';
import { useContext, useEffect, useState } from 'react';
import { type DNode, EditorContext, SIDES } from './diagram-types';
import { NodeLabel } from './NodeLabel';
import { ShapeSvg } from './ShapeSvg';

export function DiagramNodeView({ id, data, selected }: NodeProps<DNode>) {
  const editor = useContext(EditorContext);
  const editing = editor.editingNodeId === id;
  const [draft, setDraft] = useState(data.label);
  useEffect(() => {
    if (editing) setDraft(data.label);
  }, [editing, data.label]);

  const isGroup = data.shape === 'group';
  const fill =
    data.fill ?? (isGroup ? 'color-mix(in oklch, var(--muted) 45%, transparent)' : 'var(--card)');
  const stroke = selected ? 'var(--ring)' : (data.stroke ?? 'var(--muted-foreground)');
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: double-click to edit label; keyboard path is the inspector
    <div
      className={cn('relative h-full w-full', isGroup && 'rounded-md')}
      onDoubleClick={(event) => {
        event.stopPropagation();
        editor.setEditingNodeId(id);
      }}
    >
      <NodeResizer
        isVisible={selected}
        minWidth={isGroup ? 180 : 64}
        minHeight={isGroup ? 120 : 36}
        lineClassName="!border-ring"
        handleClassName="!size-2 !rounded-sm !border-ring !bg-background"
      />
      {data.shape === 'actor' ? (
        <div className="flex h-full flex-col items-center">
          <div className="min-h-0 flex-1">
            <ShapeSvg
              shape="actor"
              fill={fill}
              stroke={stroke}
              strokeWidth={selected ? 2.5 : 1.5}
            />
          </div>
          <NodeLabel
            label={data.label}
            draft={draft}
            setDraft={setDraft}
            editing={editing}
            fontSize={data.fontSize}
            color={data.textColor}
            onCommit={() => editor.commitNodeLabel(id, draft)}
            onCancel={() => editor.setEditingNodeId(null)}
          />
        </div>
      ) : (
        <>
          <ShapeSvg
            shape={data.shape}
            fill={fill}
            stroke={stroke}
            strokeWidth={selected ? 2.5 : 1.5}
          />
          <div
            className={cn(
              'absolute inset-0 flex px-3 py-1.5',
              isGroup
                ? 'items-start justify-start pt-2'
                : 'items-center justify-center text-center',
              data.shape === 'diamond' && 'px-(--diagram-diamond-inset)',
              data.shape === 'database' && 'pt-4',
            )}
          >
            <NodeLabel
              label={data.label}
              draft={draft}
              setDraft={setDraft}
              editing={editing}
              fontSize={data.fontSize}
              color={data.textColor}
              bold={isGroup}
              onCommit={() => editor.commitNodeLabel(id, draft)}
              onCancel={() => editor.setEditingNodeId(null)}
            />
          </div>
        </>
      )}
      {SIDES.map((side) => (
        <Handle
          key={side.id}
          id={side.id}
          type="source"
          position={side.position}
          className="diagram-handle"
        />
      ))}
    </div>
  );
}
