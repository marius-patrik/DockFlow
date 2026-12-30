import { useId, useMemo, useState } from 'react';
import { ColorPicker } from '@/components/ColorPicker';
import { NumericInput } from '@/components/numeric-input';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { defaultShaderTree } from '@/lib/blender/default-shader-tree';
import { evaluateShaderTree } from '@/lib/blender/evaluate-shader-tree';
import { hexToLinear } from '@/lib/blender/hex-to-linear';
import { linearToHex } from '@/lib/blender/linear-to-hex';
import type { NodeGroupOperator, NodeGroupOperatorOptions } from '@/lib/blender/node-groups';
import { normalizeShaderTree } from '@/lib/blender/normalize-shader-tree';
import type { BlenderMaterial, BlenderSceneDocument, Vec3 } from '@/lib/blender/scene-types';
import { searchShaderNodes } from '@/lib/blender/search-shader-nodes';
import { shaderNodeDefFor } from '@/lib/blender/shader-node-def-for';
import type { ShaderNodeOperator, ShaderNodeOperatorOptions } from '@/lib/blender/shader-nodes';
import { shaderPreviewSvg } from '@/lib/blender/shader-preview-svg';
import { socketsCompatible } from '@/lib/blender/sockets-compatible';
import { NodeGroupProperties } from './NodeGroupProperties';

/** Shader editor (slice 22, §8): searchable add menu, node list
 * with mute/duplicate/delete, per-node socket inputs + properties,
 * link pickers per input socket, colour-ramp stops, evaluated
 * readout and UV preview thumbnail. Edits run server-side through
 * blender.materialNodeOperator (same procedure agents use); the
 * preview/readout echo the deterministic evaluator locally. */
interface Props {
  document: BlenderSceneDocument;
  material: BlenderMaterial;
  images?: import('@/lib/blender/scene-types').BlenderImage[];
  onOperator: (operator: ShaderNodeOperator, options?: ShaderNodeOperatorOptions) => void;
  onGroupOperator: (operator: NodeGroupOperator, options?: NodeGroupOperatorOptions) => void;
}

const selectClass = 'h-9 w-full rounded-md border border-input bg-background px-2 text-sm';

export function ShaderNodeProperties({
  document,
  material,
  images = [],
  onOperator,
  onGroupOperator,
}: Props) {
  const [query, setQuery] = useState('');
  const [addType, setAddType] = useState('noiseTexture');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const searchId = useId();
  const addId = useId();
  const groups = useMemo(() => document.nodeGroups ?? [], [document]);
  const tree = useMemo(
    () =>
      material.nodeTree
        ? normalizeShaderTree(material.nodeTree, groups)
        : defaultShaderTree(material),
    [material, groups],
  );
  const evaluation = useMemo(
    () => evaluateShaderTree(material, {}, images, groups),
    [material, images, groups],
  );
  const preview = useMemo(
    () => shaderPreviewSvg(material, 96, 12, images, groups),
    [material, images, groups],
  );
  const selected = tree.nodes.find((n) => n.id === selectedId) ?? tree.nodes[0] ?? null;
  const selectedDef = selected ? shaderNodeDefFor(selected, groups) : undefined;
  const catalogue = searchShaderNodes(query);

  return (
    <div className="space-y-2 border-t border-border pt-2">
      <h4 className="text-xs font-medium">Shader nodes</h4>
      <div className="flex items-start gap-2">
        <img
          alt={`${material.name} shader preview`}
          className="h-16 w-16 rounded-md border border-border"
          src={`data:image/svg+xml;utf8,${encodeURIComponent(preview)}`}
        />
        <p className="min-w-0 flex-1 text-xs text-muted-foreground">
          {tree.nodes.length} nodes · {tree.links.length} links
          <br />
          Base {linearToHex(evaluation.principled.baseColor)} · roughness{' '}
          {evaluation.principled.roughness.toFixed(2)} · metallic{' '}
          {evaluation.principled.metallic.toFixed(2)} · alpha{' '}
          {evaluation.principled.alpha.toFixed(2)}
          {evaluation.volumeDensity > 0 && (
            <>
              <br />
              Volume density {evaluation.volumeDensity.toFixed(2)}
            </>
          )}
        </p>
      </div>
      <label htmlFor={searchId} className="block text-xs text-muted-foreground">
        Add node
        <span className="flex gap-1">
          <Input
            id={searchId}
            aria-label="Search shader nodes"
            placeholder="Search…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </span>
      </label>
      <div className="flex gap-1">
        <select
          id={addId}
          aria-label="Node type"
          className={selectClass}
          value={addType}
          onChange={(e) => setAddType(e.target.value)}
        >
          {catalogue.map((def) => (
            <option key={def.type} value={def.type}>
              {def.category} · {def.label}
            </option>
          ))}
        </select>
        <Button
          size="sm"
          variant="outline"
          disabled={catalogue.length === 0}
          onClick={() => onOperator('add', { nodeType: addType })}
        >
          Add
        </Button>
      </div>
      <div className="flex flex-wrap gap-1">
        <Button size="sm" variant="ghost" onClick={() => onOperator('autoLayout')}>
          Auto-layout
        </Button>
        <Button size="sm" variant="ghost" onClick={() => onOperator('reset')}>
          Reset tree
        </Button>
      </div>
      <div className="space-y-1">
        {tree.nodes.map((node) => (
          <Button
            variant="outline"
            size="sm"
            key={node.id}
            type="button"
            className={`block w-full truncate inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-start text-xs ${
              selected?.id === node.id ? 'border-primary' : 'border-border'
            } ${node.muted ? 'opacity-50' : ''}`}
            onClick={() => setSelectedId(node.id)}
          >
            {node.name}
            <span className="text-muted-foreground">
              {' '}
              · {shaderNodeDefFor(node, groups)?.category ?? node.type}
              {node.muted ? ' · muted' : ''}
            </span>
          </Button>
        ))}
      </div>

      {selected && selectedDef && (
        <div className="space-y-2 rounded-md border border-border p-2">
          <Input
            aria-label="Node name"
            value={selected.name}
            onChange={(e) => onOperator('rename', { nodeId: selected.id, name: e.target.value })}
          />
          <div className="flex flex-wrap gap-1">
            <Button
              size="sm"
              variant={selected.muted ? 'default' : 'outline'}
              onClick={() => onOperator('toggleMute', { nodeId: selected.id })}
            >
              Mute
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => onOperator('duplicate', { nodeId: selected.id })}
            >
              Duplicate
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => onOperator('remove', { nodeId: selected.id })}
            >
              Delete
            </Button>
          </div>

          {Object.entries(selectedDef.propOptions ?? {}).map(([prop, options]) => (
            <label
              key={prop}
              htmlFor={`shader-prop-${prop}`}
              className="block text-xs text-muted-foreground"
            >
              {prop}
              <select
                id={`shader-prop-${prop}`}
                aria-label={prop}
                className={selectClass}
                value={String(selected.props[prop] ?? options[0])}
                onChange={(e) =>
                  onOperator('setProp', { nodeId: selected.id, prop, propValue: e.target.value })
                }
              >
                {options.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>
          ))}
          {Object.entries(selected.props)
            .filter(([prop]) => !selectedDef.propOptions?.[prop] && prop !== 'groupId')
            .map(([prop, value]) =>
              typeof value === 'boolean' ? (
                <label
                  key={prop}
                  className="flex items-center justify-between text-xs text-muted-foreground"
                >
                  {prop}
                  <input
                    type="checkbox"
                    checked={value}
                    onChange={(e) =>
                      onOperator('setProp', {
                        nodeId: selected.id,
                        prop,
                        propValue: e.target.checked,
                      })
                    }
                  />
                </label>
              ) : (
                <label
                  key={prop}
                  htmlFor={`shader-prop-text-${prop}`}
                  className="block text-xs text-muted-foreground"
                >
                  {prop}
                  {typeof value === 'number' ? (
                    <NumericInput
                      id={`shader-prop-text-${prop}`}
                      aria-label={prop}
                      step={0.05}
                      value={value}
                      onChange={(propValue) =>
                        onOperator('setProp', { nodeId: selected.id, prop, propValue })
                      }
                    />
                  ) : (
                    <Input
                      id={`shader-prop-text-${prop}`}
                      aria-label={prop}
                      value={String(value)}
                      onChange={(e) =>
                        onOperator('setProp', {
                          nodeId: selected.id,
                          prop,
                          propValue: e.target.value,
                        })
                      }
                    />
                  )}
                </label>
              ),
            )}

          {selectedDef.inputs.map((socket) => {
            const link = tree.links.find(
              (l) => l.toNode === selected.id && l.toSocket === socket.name,
            );
            const sources = tree.nodes
              .filter((n) => n.id !== selected.id)
              .flatMap((n) =>
                (shaderNodeDefFor(n, groups)?.outputs ?? [])
                  .filter((out) => socketsCompatible(out.type, socket.type))
                  .map((out) => ({
                    value: `${n.id}|${out.name}`,
                    label: `${n.name} · ${out.name}`,
                  })),
              );
            const raw = selected.inputs[socket.name];
            return (
              <div key={socket.name} className="space-y-1">
                <span className="flex items-center justify-between text-xs text-muted-foreground">
                  {socket.name}
                  {socket.panel ? ` (${socket.panel})` : ''}
                  <span>{socket.type}</span>
                </span>
                {socket.tooltip && (
                  <span className="block text-xs text-muted-foreground">{socket.tooltip}</span>
                )}
                <select
                  aria-label={`${socket.name} link`}
                  className={selectClass}
                  value={link ? `${link.fromNode}|${link.fromSocket}` : ''}
                  onChange={(e) => {
                    if (!e.target.value) {
                      onOperator('unlink', { nodeId: selected.id, socket: socket.name });
                      return;
                    }
                    const [fromNode, fromSocket] = e.target.value.split('|');
                    onOperator('link', {
                      link: {
                        fromNode: fromNode as string,
                        fromSocket: fromSocket as string,
                        toNode: selected.id,
                        toSocket: socket.name,
                      },
                    });
                  }}
                >
                  <option value="">(unlinked)</option>
                  {sources.map((source) => (
                    <option key={source.value} value={source.value}>
                      {source.label}
                    </option>
                  ))}
                </select>
                {!link && socket.type === 'float' && (
                  <NumericInput
                    id={`shader-${selected.id}-${socket.name}`}
                    aria-label={`${socket.name} value`}
                    step={0.05}
                    className={selectClass}
                    value={typeof raw === 'number' ? raw : 0}
                    onChange={(value) =>
                      onOperator('setInput', {
                        nodeId: selected.id,
                        socket: socket.name,
                        value,
                      })
                    }
                  />
                )}
                {!link && (socket.type === 'color' || socket.type === 'vector') && (
                  <ColorPicker
                    compact
                    label={`${socket.name} colour`}
                    value={linearToHex((raw as Vec3) ?? [0.8, 0.8, 0.8])}
                    onChange={(value) =>
                      onOperator('setInput', {
                        nodeId: selected.id,
                        socket: socket.name,
                        value: hexToLinear(value),
                      })
                    }
                  />
                )}
              </div>
            );
          })}

          {selected.type === 'colorRamp' && selected.stops && (
            <div className="space-y-1">
              <span className="text-xs text-muted-foreground">Ramp stops</span>
              {selected.stops.map((stop, index) => (
                <div
                  key={`${stop.position}-${stop.color.join(',')}`}
                  className="flex items-center gap-1"
                >
                  <NumericInput
                    id={`shader-${selected.id}-stop-${index}`}
                    aria-label={`Stop ${index} position`}
                    min={0}
                    max={1}
                    step={0.05}
                    className={selectClass}
                    value={stop.position}
                    onChange={(position) => {
                      const stops = selected.stops?.map((s, i) =>
                        i === index ? { ...s, position } : s,
                      );
                      if (stops) onOperator('setStops', { nodeId: selected.id, stops });
                    }}
                  />
                  <ColorPicker
                    compact
                    label={`Stop ${index} colour`}
                    value={linearToHex(stop.color)}
                    onChange={(value) => {
                      const stops = selected.stops?.map((s, i) =>
                        i === index ? { ...s, color: hexToLinear(value) } : s,
                      );
                      if (stops) onOperator('setStops', { nodeId: selected.id, stops });
                    }}
                  />
                </div>
              ))}
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  onOperator('setStops', {
                    nodeId: selected.id,
                    stops: [...(selected.stops ?? []), { position: 0.5, color: [0.5, 0.5, 0.5] }],
                  })
                }
              >
                Add stop
              </Button>
            </div>
          )}
        </div>
      )}
      <NodeGroupProperties
        document={document}
        material={material}
        selectedNode={selected}
        onGroupOperator={onGroupOperator}
      />
    </div>
  );
}
