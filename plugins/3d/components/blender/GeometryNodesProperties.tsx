import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { useId, useMemo, useState } from 'react';
import {
  evaluateGeometryGroup,
  GEOMETRY_NODE_CATALOGUE,
  type GeometryNodeOperator,
  type GeometryNodeOperatorOptions,
  geometryNodeDefinition,
  geometryNodeGroupUsers,
} from '../../functions/geometry-nodes';
import { primitiveMesh } from '../../functions/primitive-mesh';
import type {
  BlenderGeometrySocketValue,
  BlenderObject,
  BlenderSceneDocument,
  Vec3,
} from '../../functions/scene-types';

/** Geometry Nodes section (slice 27, §9): group data-block picker,
 * searchable node add, node list with socket editors + link
 * pickers, interface sockets, live evaluation readout (counts,
 * warnings) and spreadsheet for the selected object. Edits run
 * server-side through blender.geometryNodeOperator; evaluation here
 * is the client echo of the same engine. */
interface Props {
  document: BlenderSceneDocument;
  selected: BlenderObject | null;
  onOperator: (operator: GeometryNodeOperator, options?: GeometryNodeOperatorOptions) => void;
}

const selectClass = 'h-9 w-full rounded-md border border-input bg-background px-2 text-sm';

const PROP_OPTIONS: Record<string, string[]> = {
  operation: [
    'add',
    'subtract',
    'multiply',
    'divide',
    'power',
    'sqrt',
    'absolute',
    'minimum',
    'maximum',
    'lessThan',
    'greaterThan',
    'lessEqual',
    'greaterEqual',
    'equal',
    'notEqual',
    'round',
    'floor',
    'ceil',
    'fraction',
    'modulo',
    'snap',
    'sine',
    'cosine',
    'tangent',
    'crossProduct',
    'dotProduct',
    'distance',
    'length',
    'normalize',
    'project',
    'reflect',
    'scale',
    'and',
    'or',
    'not',
    'xor',
    'nand',
    'nor',
  ],
  domain: ['point', 'face'],
  dataType: ['float', 'int', 'bool', 'vector', 'color'],
};

function SocketValueEditor({
  value,
  onChange,
  label,
}: {
  value: BlenderGeometrySocketValue;
  onChange: (value: BlenderGeometrySocketValue) => void;
  label: string;
}) {
  const id = useId();
  if (typeof value === 'boolean') {
    return (
      <label className="flex items-center gap-2 text-xs text-muted-foreground">
        <Checkbox checked={value} onCheckedChange={(e) => onChange(e)} />
        {label}
      </label>
    );
  }
  if (Array.isArray(value)) {
    return (
      <div className="grid grid-cols-3 gap-1">
        {value.map((component, axis) => (
          <label
            key={'XYZ'[axis]}
            htmlFor={`${id}-${axis}`}
            className="block text-xs text-muted-foreground"
          >
            {label} {'XYZ'[axis]}
            <NumericInput
              id={`${id}-${axis}`}
              step={0.1}
              value={Number(component.toFixed(4))}
              onChange={(nextValue) => {
                const next = [...value] as Vec3;
                next[axis] = nextValue;
                onChange(next);
              }}
            />
          </label>
        ))}
      </div>
    );
  }
  if (typeof value === 'string') {
    return (
      <label htmlFor={id} className="block text-xs text-muted-foreground">
        {label}
        <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} />
      </label>
    );
  }
  return (
    <label htmlFor={id} className="block text-xs text-muted-foreground">
      {label}
      <NumericInput
        id={id}
        step={0.1}
        value={Number(value.toFixed(4))}
        onChange={(next) => onChange(next)}
      />
    </label>
  );
}

export function GeometryNodesProperties({ document, selected, onOperator }: Props) {
  const groups = useMemo(() => document.geometryNodeGroups ?? [], [document]);
  const [groupId, setGroupId] = useState<string | null>(null);
  const group = groups.find((g) => g.id === groupId) ?? groups[0] ?? null;
  const [nodeId, setNodeId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [addType, setAddType] = useState('cube');
  const [interfaceName, setInterfaceName] = useState('');
  const [interfaceType, setInterfaceType] = useState('float');
  const groupSelectId = useId();

  const catalogue = GEOMETRY_NODE_CATALOGUE.filter(
    (def) =>
      def.label.toLowerCase().includes(search.toLowerCase()) ||
      def.category.toLowerCase().includes(search.toLowerCase()),
  );
  const node = group?.nodes.find((n) => n.id === nodeId) ?? group?.nodes[0] ?? null;
  const definition = node ? geometryNodeDefinition(node.type) : undefined;

  const evaluation = useMemo(() => {
    if (!group) return null;
    const baseMesh =
      selected?.mesh ??
      (selected?.primitive ? primitiveMesh(selected.primitive) : { vertices: [], faces: [] });
    const modifier = selected?.modifiers?.find(
      (m) => m.type === 'geometryNodes' && m.groupId === group.id,
    );
    try {
      return evaluateGeometryGroup(document, group, baseMesh, {
        object: selected,
        inputs: modifier?.type === 'geometryNodes' ? modifier.inputs : {},
      });
    } catch (error) {
      ignoreCaughtError(
        'evaluate geometry node group',
        error,
        'an unevaluable node group reads as no preview mesh',
      );
      return null;
    }
  }, [document, group, selected]);

  const op = (operator: GeometryNodeOperator, options: GeometryNodeOperatorOptions = {}) =>
    onOperator(operator, { ...(group ? { groupId: group.id } : {}), ...options });

  return (
    <div className="space-y-2 border-t border-border p-3">
      <p className="text-xs font-medium text-muted-foreground">Geometry Nodes</p>
      <div className="flex gap-1">
        <ChoiceSelect
          id={groupSelectId}
          aria-label="Geometry node group"
          className={selectClass}
          value={group?.id ?? ''}
          onValueChange={(e) => setGroupId(e || null)}
        >
          {groups.length === 0 && <option value="">No groups</option>}
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name} ({geometryNodeGroupUsers(document, g.id)} users)
            </option>
          ))}
        </ChoiceSelect>
        <Button size="sm" variant="outline" onClick={() => op('create')}>
          New
        </Button>
      </div>
      {group && (
        <>
          <div className="flex flex-wrap gap-1">
            <Button size="sm" variant="outline" onClick={() => op('duplicate')}>
              Duplicate
            </Button>
            <Button size="sm" variant="outline" onClick={() => op('toggleFakeUser')}>
              {group.fakeUser ? 'Fake user ✓' : 'Fake user'}
            </Button>
            <Button size="sm" variant="outline" onClick={() => op('purgeUnused')}>
              Purge unused
            </Button>
            <Button size="sm" variant="outline" onClick={() => op('autoLayout')}>
              Auto-layout
            </Button>
            <Button size="sm" variant="outline" onClick={() => op('delete')}>
              Delete
            </Button>
          </div>
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search nodes…"
            aria-label="Search geometry nodes"
          />
          <div className="flex gap-1">
            <ChoiceSelect
              aria-label="Node type"
              className={selectClass}
              value={addType}
              onValueChange={(e) => setAddType(e)}
            >
              {catalogue.map((def) => (
                <option key={def.type} value={def.type}>
                  {def.category} · {def.label}
                </option>
              ))}
            </ChoiceSelect>
            <Button
              size="sm"
              variant="outline"
              onClick={() => op('addNode', { nodeType: addType })}
            >
              Add
            </Button>
          </div>
          <div className="max-h-40 space-y-1 overflow-y-auto">
            {group.nodes.map((n) => (
              <Button
                variant="secondary"
                size="default"
                key={n.id}
                type="button"
                aria-pressed={node?.id === n.id}
                data-highlight-active={node?.id === n.id || undefined}
                onClick={() => setNodeId(n.id)}
                className="flex w-full items-center gap-2 rounded-md px-2 py-1 text-start text-sm"
              >
                <span className="min-w-0 flex-1 truncate">
                  {n.name}
                  {n.muted ? ' (muted)' : ''}
                </span>
                <span className="text-xs text-muted-foreground">{n.type}</span>
              </Button>
            ))}
          </div>
          {node && definition && (
            <div className="space-y-2 rounded-md border border-border p-2">
              <div className="flex flex-wrap gap-1">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => op('toggleMute', { nodeId: node.id })}
                >
                  {node.muted ? 'Unmute' : 'Mute'}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => op('duplicateNode', { nodeId: node.id })}
                >
                  Duplicate
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => op('removeNode', { nodeId: node.id })}
                >
                  Remove
                </Button>
              </div>
              {Object.entries(node.props).map(([prop, value]) => (
                <label
                  key={prop}
                  htmlFor={`geo-prop-${prop}`}
                  className="block text-xs text-muted-foreground"
                >
                  {prop}
                  {PROP_OPTIONS[prop] ? (
                    <ChoiceSelect
                      id={`geo-prop-${prop}`}
                      className={selectClass}
                      value={String(value)}
                      onValueChange={(e) => op('setProp', { nodeId: node.id, prop, propValue: e })}
                    >
                      {PROP_OPTIONS[prop].map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </ChoiceSelect>
                  ) : typeof value === 'boolean' ? (
                    <Checkbox
                      id={`geo-prop-${prop}`}
                      className="ms-2"
                      checked={value}
                      onCheckedChange={(e) =>
                        op('setProp', { nodeId: node.id, prop, propValue: e })
                      }
                    />
                  ) : (
                    <Input
                      id={`geo-prop-${prop}`}
                      value={String(value)}
                      onChange={(e) =>
                        op('setProp', { nodeId: node.id, prop, propValue: e.target.value })
                      }
                    />
                  )}
                </label>
              ))}
              {definition.inputs.map((socket) => {
                const link = group.links.find(
                  (l) => l.toNode === node.id && l.toSocket === socket.name,
                );
                const sources = group.nodes.flatMap((source) =>
                  (geometryNodeDefinition(source.type)?.outputs ?? [])
                    .filter(
                      (out) =>
                        out.type === socket.type ||
                        (out.type !== 'geometry' && socket.type !== 'geometry'),
                    )
                    .map((out) => ({ source, out })),
                );
                return (
                  <div key={socket.name} className="space-y-1">
                    <label className="block text-xs text-muted-foreground">
                      {socket.name} ({socket.type}) link
                      <ChoiceSelect
                        className={selectClass}
                        value={link ? `${link.fromNode}:${link.fromSocket}` : ''}
                        onValueChange={(e) => {
                          if (!e) {
                            if (link) op('unlink', { linkId: link.id });
                            return;
                          }
                          const [fromNode, fromSocket] = e.split(':');
                          op('link', {
                            link: {
                              fromNode: fromNode as string,
                              fromSocket: fromSocket as string,
                              toNode: node.id,
                              toSocket: socket.name,
                            },
                          });
                        }}
                      >
                        <option value="">Unlinked</option>
                        {sources.map(({ source, out }) => (
                          <option
                            key={`${source.id}:${out.name}`}
                            value={`${source.id}:${out.name}`}
                          >
                            {source.name} · {out.name}
                          </option>
                        ))}
                      </ChoiceSelect>
                    </label>
                    {!link && socket.type !== 'geometry' && (
                      <SocketValueEditor
                        label={socket.name}
                        value={node.inputs[socket.name] ?? socket.default ?? 0}
                        onChange={(value) =>
                          op('setInput', { nodeId: node.id, socket: socket.name, value })
                        }
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">
              Interface inputs:{' '}
              {group.interface.inputs.map((s) => `${s.name} (${s.type})`).join(', ')}
            </p>
            <div className="flex gap-1">
              <Input
                value={interfaceName}
                onChange={(e) => setInterfaceName(e.target.value)}
                placeholder="Socket name"
                aria-label="Interface socket name"
              />
              <ChoiceSelect
                aria-label="Interface socket type"
                className={selectClass}
                value={interfaceType}
                onValueChange={(e) => setInterfaceType(e)}
              >
                {['float', 'int', 'bool', 'vector', 'color', 'string', 'material', 'object'].map(
                  (t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ),
                )}
              </ChoiceSelect>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  if (!interfaceName.trim()) return;
                  op('addInterfaceSocket', {
                    name: interfaceName.trim(),
                    socketType: interfaceType as never,
                    direction: 'inputs',
                  });
                  setInterfaceName('');
                }}
              >
                Add socket
              </Button>
            </div>
          </div>
          {evaluation && (
            <div className="space-y-1 text-xs text-muted-foreground">
              <p>
                Evaluated: {evaluation.mesh.vertices.length} vertices,{' '}
                {evaluation.mesh.faces.length} faces, {evaluation.geometry.instances.length}{' '}
                instances
                {selected ? ` on ${selected.name}` : ''}
              </p>
              {evaluation.warnings.map((warning) => (
                <p key={warning} className="text-destructive">
                  {warning}
                </p>
              ))}
              {evaluation.spreadsheet.attributeNames.length > 0 && (
                <div className="max-h-32 overflow-auto">
                  <table className="w-full text-start">
                    <thead>
                      <tr>
                        <th className="pe-2">Index</th>
                        <th className="pe-2">Position</th>
                        {evaluation.spreadsheet.attributeNames.map((name) => (
                          <th key={name} className="pe-2">
                            {name}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {evaluation.spreadsheet.point.slice(0, 20).map((row) => (
                        <tr key={String(row.index)}>
                          <td className="pe-2">{String(row.index)}</td>
                          <td className="pe-2">
                            {Array.isArray(row.position)
                              ? row.position.map((v) => v.toFixed(2)).join(', ')
                              : ''}
                          </td>
                          {evaluation.spreadsheet.attributeNames.map((name) => (
                            <td key={name} className="pe-2">
                              {Array.isArray(row[name])
                                ? (row[name] as number[]).map((v) => v.toFixed(2)).join(', ')
                                : String(row[name] ?? '')}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
