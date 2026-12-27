import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { compileNets, type LabelShape, type Schematic } from '@/lib/kicad/schematic';
import {
  addBusEntry,
  assignNetColor,
  breakWireAt,
  busNameInfo,
  deleteWireChain,
  deleteWireSegment,
  type RouteMode,
  setBusAlias,
  toggleJunction,
  toggleNoConnect,
} from '@/lib/kicad/schematic-wiring';

export type WiringTool = 'select' | 'wire' | 'bus' | 'label' | 'junction' | 'no-connect' | 'delete';

interface Props {
  schematic: Schematic;
  tool: WiringTool;
  routeMode: RouteMode;
  labelKind: Schematic['labels'][number]['kind'];
  labelShape: LabelShape;
  cursor: [number, number];
  selectedWireId: string | null;
  onToolChange: (tool: WiringTool) => void;
  onRouteModeChange: (mode: RouteMode) => void;
  onLabelKindChange: (kind: Schematic['labels'][number]['kind']) => void;
  onLabelShapeChange: (shape: LabelShape) => void;
  onCommit: (label: string, next: Schematic) => void;
}

const TOOLS: Array<{ tool: WiringTool; label: string }> = [
  { tool: 'wire', label: 'Wire (W)' },
  { tool: 'bus', label: 'Bus (B)' },
  { tool: 'label', label: 'Label (L)' },
  { tool: 'junction', label: 'Junction (J)' },
  { tool: 'no-connect', label: 'No-connect (X)' },
];

/**
 * Schematic wiring section (slice 28): route mode, wire/bus/label
 * tools, junction and no-connect toggles at the cursor, bus alias
 * editor, bus entry, per-net colour assignment and selected-wire
 * segment/chain operations. All operations run the shared
 * schematic-wiring engine.
 */
export function SchematicWiringSection(props: Props) {
  const { schematic } = props;
  const [aliasName, setAliasName] = useState('');
  const [aliasMembers, setAliasMembers] = useState('');
  const [busCheck, setBusCheck] = useState('');
  const [message, setMessage] = useState('');
  const nets = useMemo(() => compileNets(schematic), [schematic]);
  const selectedWire = schematic.wires.find((wire) => wire.uuid === props.selectedWireId);
  const check = busCheck.trim() ? busNameInfo(schematic, busCheck) : null;

  const run = (label: string, action: () => Schematic) => {
    try {
      props.onCommit(label, action());
      setMessage('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    }
  };

  return (
    <div className="flex flex-col gap-2 border-t pt-2 text-xs">
      <p className="font-medium">Wiring</p>
      <div className="flex flex-wrap gap-1">
        {TOOLS.map(({ tool, label }) => (
          <Button
            key={tool}
            size="sm"
            variant={props.tool === tool ? 'default' : 'outline'}
            aria-pressed={props.tool === tool}
            onClick={() => props.onToolChange(tool)}
          >
            {label}
          </Button>
        ))}
      </div>
      <label className="flex items-center justify-between gap-2">
        Route mode
        <select
          className="h-7 rounded-md border bg-background px-1"
          value={props.routeMode}
          onChange={(event) => props.onRouteModeChange(event.target.value as RouteMode)}
        >
          <option value="orthogonal">Orthogonal</option>
          <option value="diagonal45">45°</option>
          <option value="free">Free angle</option>
        </select>
      </label>
      <label className="flex items-center justify-between gap-2">
        Label kind
        <select
          className="h-7 rounded-md border bg-background px-1"
          value={props.labelKind}
          onChange={(event) =>
            props.onLabelKindChange(event.target.value as Schematic['labels'][number]['kind'])
          }
        >
          <option value="label">Local</option>
          <option value="global_label">Global</option>
          <option value="hierarchical_label">Hierarchical</option>
        </select>
      </label>
      <label className="flex items-center justify-between gap-2">
        Label shape
        <select
          className="h-7 rounded-md border bg-background px-1"
          value={props.labelShape}
          onChange={(event) => props.onLabelShapeChange(event.target.value as LabelShape)}
        >
          <option value="input">Input</option>
          <option value="output">Output</option>
          <option value="bidirectional">Bidirectional</option>
          <option value="tri_state">Tri-state</option>
          <option value="passive">Passive</option>
        </select>
      </label>
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            run('Toggle junction', () => toggleJunction(schematic, props.cursor).schematic)
          }
        >
          Junction at cursor
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            run('Toggle no-connect', () => toggleNoConnect(schematic, props.cursor).schematic)
          }
        >
          No-connect at cursor
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => run('Add bus entry', () => addBusEntry(schematic, props.cursor).schematic)}
        >
          Bus entry at cursor
        </Button>
      </div>
      <p className="font-medium">Bus aliases</p>
      {schematic.busAliases.map((alias) => (
        <div key={alias.name} className="flex items-center justify-between gap-2">
          <span>
            {alias.name}: {alias.members.join(' ')}
          </span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              run(`Delete bus alias ${alias.name}`, () => setBusAlias(schematic, alias.name, []))
            }
          >
            Delete
          </Button>
        </div>
      ))}
      <Input
        value={aliasName}
        onChange={(event) => setAliasName(event.target.value)}
        placeholder="Alias name, e.g. CTRL"
        aria-label="Bus alias name"
        className="h-7"
      />
      <Input
        value={aliasMembers}
        onChange={(event) => setAliasMembers(event.target.value)}
        placeholder="Members, e.g. CS CLK MOSI"
        aria-label="Bus alias members"
        className="h-7"
      />
      <Button
        size="sm"
        variant="outline"
        disabled={!aliasName.trim() || !aliasMembers.trim()}
        onClick={() =>
          run(`Set bus alias ${aliasName.trim()}`, () =>
            setBusAlias(schematic, aliasName, aliasMembers.trim().split(/\s+/)),
          )
        }
      >
        Save bus alias
      </Button>
      <Input
        value={busCheck}
        onChange={(event) => setBusCheck(event.target.value)}
        placeholder="Check bus name, e.g. DATA[0..7]"
        aria-label="Check bus name"
        className="h-7"
      />
      {check && (
        <p className="text-muted-foreground">
          {check.error ?? `${check.isBus ? 'Bus' : 'Net'}: ${check.members.join(', ')}`}
        </p>
      )}
      {selectedWire && (
        <>
          <p className="font-medium">
            Selected {selectedWire.kind === 'bus' ? 'bus' : 'wire'} ({selectedWire.points.length}{' '}
            points)
          </p>
          <div className="flex flex-wrap gap-1">
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                run(
                  'Break wire',
                  () => breakWireAt(schematic, selectedWire.uuid, props.cursor).schematic,
                )
              }
            >
              Break at cursor
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                run('Delete wire segment', () => deleteWireSegment(schematic, selectedWire.uuid, 0))
              }
            >
              Delete first segment
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                run(
                  'Delete wire chain',
                  () => deleteWireChain(schematic, selectedWire.uuid).schematic,
                )
              }
            >
              Delete chain
            </Button>
          </div>
        </>
      )}
      <p className="font-medium">Net colours</p>
      <div className="flex max-h-40 flex-col gap-1 overflow-y-auto">
        {nets.slice(0, 40).map((net) => (
          <div key={net.name} className="flex items-center justify-between gap-2">
            <span className="truncate">
              {net.name} ({net.pins.length} pins)
            </span>
            <span className="flex items-center gap-1">
              <input
                type="color"
                aria-label={`Colour for net ${net.name}`}
                value={schematic.netColors[net.name] ?? '#888888'}
                onChange={(event) =>
                  run(`Colour net ${net.name}`, () =>
                    assignNetColor(schematic, net.name, event.target.value),
                  )
                }
              />
              {schematic.netColors[net.name] && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    run(`Clear colour for net ${net.name}`, () =>
                      assignNetColor(schematic, net.name, null),
                    )
                  }
                >
                  Clear
                </Button>
              )}
            </span>
          </div>
        ))}
        {nets.length === 0 && <p className="text-muted-foreground">No nets yet</p>}
      </div>
      {message && <p className="text-destructive">{message}</p>}
    </div>
  );
}
