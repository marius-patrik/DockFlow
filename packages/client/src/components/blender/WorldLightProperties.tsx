import { useId, useMemo, useState } from 'react';
import { ColorPicker } from '@/components/ColorPicker';
import { NumericInput } from '@/components/numeric-input';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { activeWorld } from '@/lib/blender/active-world';
import { defaultLightTree } from '@/lib/blender/default-light-tree';
import { defaultWorldTree } from '@/lib/blender/default-world-tree';
import { evaluateLight } from '@/lib/blender/evaluate-light';
import { evaluateWorld } from '@/lib/blender/evaluate-world';
import { hexToLinear } from '@/lib/blender/hex-to-linear';
import { linearToHex } from '@/lib/blender/linear-to-hex';
import type {
  BlenderObject,
  BlenderSceneDocument,
  BlenderShaderNodeTree,
  Vec3,
} from '@/lib/blender/scene-types';
import { searchShaderNodes } from '@/lib/blender/search-shader-nodes';
import { shaderNodeDefFor } from '@/lib/blender/shader-node-def-for';
import type { ShaderNodeOperator, ShaderNodeOperatorOptions } from '@/lib/blender/shader-nodes';
import { socketsCompatible } from '@/lib/blender/sockets-compatible';
import type { WorldOperator, WorldOperatorOptions } from '@/lib/blender/worlds';

/** World & light shader section (slice 26, §8): world data-block
 * picker + create/duplicate/delete/fake-user/purge, colour/
 * strength/use-nodes, mist controls, evaluated camera vs shadow
 * radiance readout, world node list with link pickers; selected
 * light's use-nodes toggle, evaluated colour/energy at a distance,
 * light node list. Edits run server-side through
 * blender.worldOperator / blender.lightTreeOperator. */
interface Props {
  document: BlenderSceneDocument;
  selected: BlenderObject | null;
  onWorldOperator: (operator: WorldOperator, options?: WorldOperatorOptions) => void;
  onLightTreeOperator: (
    operator: Exclude<ShaderNodeOperator, 'reset'> | 'resetTree' | 'setUseNodes',
    options?: ShaderNodeOperatorOptions & { useNodes?: boolean },
  ) => void;
}

const selectClass = 'h-9 w-full rounded-md border border-input bg-background px-2 text-sm';

function TreeEditor({
  document,
  tree,
  addTypes,
  onOperator,
}: {
  document: BlenderSceneDocument;
  tree: BlenderShaderNodeTree;
  addTypes: string[];
  onOperator: (operator: ShaderNodeOperator, options?: ShaderNodeOperatorOptions) => void;
}) {
  const groups = useMemo(() => document.nodeGroups ?? [], [document]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [addType, setAddType] = useState(addTypes[0] ?? 'background');
  const addId = useId();
  const catalogue = searchShaderNodes('').filter((def) => addTypes.includes(def.type));
  const selected = tree.nodes.find((n) => n.id === selectedId) ?? tree.nodes[0] ?? null;
  const selectedDef = selected ? shaderNodeDefFor(selected, groups) : undefined;
  return (
    <div className="space-y-2">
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
          onClick={() => onOperator('add', { nodeType: addType })}
        >
          Add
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
              htmlFor={`world-prop-${prop}`}
              className="block text-xs text-muted-foreground"
            >
              {prop}
              <select
                id={`world-prop-${prop}`}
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
                  <span>{socket.type}</span>
                </span>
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
                    id={`tree-${selected.id}-${socket.name}`}
                    aria-label={`${socket.name} value`}
                    step={0.05}
                    value={typeof raw === 'number' ? raw : 0}
                    onChange={(value) =>
                      onOperator('setInput', { nodeId: selected.id, socket: socket.name, value })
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
        </div>
      )}
    </div>
  );
}

export function WorldLightProperties({
  document,
  selected,
  onWorldOperator,
  onLightTreeOperator,
}: Props) {
  const worlds = document.worlds ?? [];
  const world = activeWorld(document);
  const [distance, setDistance] = useState(2);
  const worldId = useId();
  const camera = useMemo(
    () => evaluateWorld(document, { direction: [0, 1, 0], rayType: 'camera', distance }),
    [document, distance],
  );
  const shadow = useMemo(
    () => evaluateWorld(document, { direction: [0, 1, 0], rayType: 'shadow', distance }),
    [document, distance],
  );
  const light = selected?.kind === 'light' && selected.light ? selected : null;
  const lightEvaluation = useMemo(
    () => (light ? evaluateLight(document, light, { distance }) : null),
    [document, light, distance],
  );

  return (
    <div className="space-y-2 border-t border-border p-3">
      <p className="text-xs font-medium text-muted-foreground">World &amp; light shader</p>
      <label htmlFor={worldId} className="block text-xs text-muted-foreground">
        Active world
        <select
          id={worldId}
          aria-label="Active world"
          className={selectClass}
          value={world?.id ?? ''}
          onChange={(e) => onWorldOperator('setActive', { worldId: e.target.value })}
        >
          {worlds.length === 0 && <option value="">(no world)</option>}
          {worlds.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
              {w.fakeUser ? ' · fake user' : ''}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap gap-1">
        <Button size="sm" variant="outline" onClick={() => onWorldOperator('create')}>
          New world
        </Button>
        {world && (
          <>
            <Button
              size="sm"
              variant="outline"
              onClick={() => onWorldOperator('duplicate', { worldId: world.id })}
            >
              Duplicate
            </Button>
            <Button
              size="sm"
              variant={world.fakeUser ? 'default' : 'outline'}
              onClick={() => onWorldOperator('toggleFakeUser', { worldId: world.id })}
            >
              Fake user
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={worlds.length <= 1}
              onClick={() => onWorldOperator('delete', { worldId: world.id })}
            >
              Delete
            </Button>
            <Button size="sm" variant="ghost" onClick={() => onWorldOperator('purgeUnused')}>
              Purge unused
            </Button>
          </>
        )}
      </div>
      {world && (
        <>
          <Input
            aria-label="World name"
            defaultValue={world.name}
            key={world.id}
            onBlur={(e) => {
              if (e.target.value.trim() && e.target.value.trim() !== world.name)
                onWorldOperator('rename', { worldId: world.id, name: e.target.value });
            }}
          />
          <label className="flex items-center justify-between text-xs text-muted-foreground">
            Use nodes
            <input
              type="checkbox"
              checked={world.useNodes}
              onChange={(e) =>
                onWorldOperator('update', { worldId: world.id, useNodes: e.target.checked })
              }
            />
          </label>
          <ColorPicker
            label="Background"
            value={linearToHex(world.color)}
            onChange={(color) => {
              if (/^#[0-9a-fA-F]{6}$/.test(color))
                onWorldOperator('update', { worldId: world.id, color: hexToLinear(color) });
            }}
          />
          <label htmlFor="world-strength" className="block text-xs text-muted-foreground">
            Strength
            <NumericInput
              id="world-strength"
              aria-label="World strength"
              min={0}
              step={0.1}
              value={world.strength}
              onChange={(strength) => onWorldOperator('update', { worldId: world.id, strength })}
            />
          </label>
          <label className="flex items-center justify-between text-xs text-muted-foreground">
            Mist
            <input
              type="checkbox"
              checked={world.mist.use}
              onChange={(e) =>
                onWorldOperator('update', { worldId: world.id, mist: { use: e.target.checked } })
              }
            />
          </label>
          {world.mist.use && (
            <div className="grid grid-cols-3 gap-1">
              {(['start', 'depth', 'height'] as const).map((field) => (
                <label
                  key={field}
                  htmlFor={`world-mist-${field}`}
                  className="block text-xs text-muted-foreground"
                >
                  {field}
                  <NumericInput
                    id={`world-mist-${field}`}
                    aria-label={`Mist ${field}`}
                    step={0.5}
                    value={world.mist[field]}
                    onChange={(value) =>
                      onWorldOperator('update', { worldId: world.id, mist: { [field]: value } })
                    }
                  />
                </label>
              ))}
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            Camera radiance {linearToHex(camera.radiance)} · shadow {linearToHex(shadow.radiance)}
            <br />
            Volume density {camera.volumeDensity.toFixed(2)} · mist at {distance}m{' '}
            {camera.mistFactor.toFixed(2)}
          </p>
          {world.useNodes && (
            <>
              <TreeEditor
                document={document}
                tree={world.nodeTree ?? defaultWorldTree(world)}
                addTypes={[
                  'background',
                  'skyTexture',
                  'environmentTexture',
                  'mixShader',
                  'addShader',
                  'volumeScatter',
                  'volumeAbsorption',
                  'principledVolume',
                  'lightPath',
                  'textureCoordinate',
                  'mapping',
                  'noiseTexture',
                  'colorRamp',
                  'worldOutput',
                ]}
                onOperator={(operator, options) =>
                  onWorldOperator('treeOperator', {
                    worldId: world.id,
                    treeOperator: operator,
                    treeOptions: options,
                  })
                }
              />
              <Button
                size="sm"
                variant="ghost"
                onClick={() => onWorldOperator('resetTree', { worldId: world.id })}
              >
                Reset world tree
              </Button>
            </>
          )}
        </>
      )}
      <label htmlFor="world-eval-distance" className="block text-xs text-muted-foreground">
        Evaluation distance (m)
        <NumericInput
          id="world-eval-distance"
          aria-label="Evaluation distance"
          min={0.01}
          step={0.5}
          value={distance}
          onChange={setDistance}
        />
      </label>
      {light?.light && lightEvaluation && (
        <div className="space-y-2 border-t border-border pt-2">
          <p className="text-xs font-medium text-muted-foreground">Light shader · {light.name}</p>
          <label className="flex items-center justify-between text-xs text-muted-foreground">
            Use nodes
            <input
              type="checkbox"
              checked={light.light.useNodes === true}
              onChange={(e) => onLightTreeOperator('setUseNodes', { useNodes: e.target.checked })}
            />
          </label>
          <p className="text-xs text-muted-foreground">
            At {distance}m: colour {lightEvaluation.color} · energy{' '}
            {lightEvaluation.energy.toFixed(2)}
            {lightEvaluation.useNodes &&
              ` (node strength ${lightEvaluation.nodeStrength.toFixed(3)})`}
          </p>
          {light.light.useNodes && (
            <>
              <TreeEditor
                document={document}
                tree={light.light.nodeTree ?? defaultLightTree(light.light.color)}
                addTypes={[
                  'emission',
                  'lightFalloff',
                  'iesTexture',
                  'mixColor',
                  'colorRamp',
                  'blackbody',
                  'wavelength',
                  'math',
                  'lightOutput',
                ]}
                onOperator={(operator, options) =>
                  onLightTreeOperator(operator === 'reset' ? 'resetTree' : operator, options)
                }
              />
              <Button size="sm" variant="ghost" onClick={() => onLightTreeOperator('resetTree')}>
                Reset light tree
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
