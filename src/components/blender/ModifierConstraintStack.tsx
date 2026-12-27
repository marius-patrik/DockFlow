import { ArrowDown, ArrowUp, Copy, Eye, EyeOff, Trash2 } from 'lucide-react';
import { useId } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type {
  BlenderConstraint,
  BlenderConstraintType,
  BlenderGeometryNodeGroup,
  BlenderModifier,
  BlenderObject,
} from '@/lib/blender/scene-types';

const MODIFIER_TYPES: BlenderModifier['type'][] = [
  'array',
  'mirror',
  'subdivision',
  'solidify',
  'simpleDeform',
  'lattice',
  'triangulate',
  'smooth',
  'geometryNodes',
];
const CONSTRAINT_TYPES: BlenderConstraintType[] = [
  'copyLocation',
  'copyRotation',
  'copyScale',
  'copyTransforms',
  'limitLocation',
  'limitRotation',
  'limitScale',
  'dampedTrack',
];

interface Props {
  object: BlenderObject;
  objects: BlenderObject[];
  geometryNodeGroups?: BlenderGeometryNodeGroup[];
  onAddModifier: (type: BlenderModifier['type']) => void;
  onUpdateModifier: (modifier: BlenderModifier) => void;
  onRemoveModifier: (id: string) => void;
  onMoveModifier: (id: string, direction: 'up' | 'down') => void;
  onDuplicateModifier: (id: string) => void;
  onApplyModifier: (id: string) => void;
  onAddConstraint: (type: BlenderConstraintType) => void;
  onUpdateConstraint: (constraint: BlenderConstraint) => void;
  onRemoveConstraint: (id: string) => void;
  onMoveConstraint: (id: string, direction: 'up' | 'down') => void;
}

function NumberField(props: {
  label: string;
  value: number;
  step?: string | undefined;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className="block text-xs text-muted-foreground">
      {props.label}
      <Input
        id={id}
        type="number"
        step={props.step ?? '0.1'}
        value={Number(props.value.toFixed(4))}
        onChange={(e) => props.onChange(Number(e.target.value) || 0)}
      />
    </label>
  );
}

function ModifierParams(props: {
  modifier: BlenderModifier;
  objects: BlenderObject[];
  geometryNodeGroups?: BlenderGeometryNodeGroup[];
  onChange: (modifier: BlenderModifier) => void;
}) {
  const m = props.modifier;
  const set = (patch: Partial<BlenderModifier>) =>
    props.onChange({ ...m, ...patch } as BlenderModifier);
  switch (m.type) {
    case 'array':
      return (
        <div className="grid grid-cols-2 gap-1">
          <NumberField
            label="Count"
            step="1"
            value={m.count}
            onChange={(v) => set({ count: Math.max(1, Math.floor(v)) })}
          />
          <NumberField
            label="Offset X"
            value={m.offset[0]}
            onChange={(v) => set({ offset: [v, m.offset[1], m.offset[2]] })}
          />
          <NumberField
            label="Offset Y"
            value={m.offset[1]}
            onChange={(v) => set({ offset: [m.offset[0], v, m.offset[2]] })}
          />
          <NumberField
            label="Offset Z"
            value={m.offset[2]}
            onChange={(v) => set({ offset: [m.offset[0], m.offset[1], v] })}
          />
        </div>
      );
    case 'mirror':
      return (
        <div className="flex gap-2 text-xs">
          {(['X', 'Y', 'Z'] as const).map((axis, i) => (
            <label key={axis} className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={m.axes[i]}
                onChange={(e) => {
                  const axes = [...m.axes] as [boolean, boolean, boolean];
                  axes[i] = e.target.checked;
                  set({ axes });
                }}
              />
              {axis}
            </label>
          ))}
        </div>
      );
    case 'subdivision':
      return (
        <div className="grid grid-cols-2 gap-1">
          <NumberField
            label="Levels"
            step="1"
            value={m.levels}
            onChange={(v) => set({ levels: Math.max(0, Math.min(4, Math.floor(v))) })}
          />
          <label className="block text-xs text-muted-foreground">
            Type
            <select
              className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
              value={m.subdivisionType}
              onChange={(e) =>
                set({ subdivisionType: e.target.value as 'catmullClark' | 'simple' })
              }
            >
              <option value="catmullClark">Catmull-Clark</option>
              <option value="simple">Simple</option>
            </select>
          </label>
        </div>
      );
    case 'solidify':
      return (
        <div className="grid grid-cols-2 gap-1">
          <NumberField
            label="Thickness"
            step="0.01"
            value={m.thickness}
            onChange={(v) => set({ thickness: v })}
          />
          <NumberField
            label="Offset"
            step="0.1"
            value={m.offset}
            onChange={(v) => set({ offset: Math.max(-1, Math.min(1, v)) })}
          />
        </div>
      );
    case 'simpleDeform':
      return (
        <div className="grid grid-cols-2 gap-1">
          <label className="block text-xs text-muted-foreground">
            Mode
            <select
              className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
              value={m.mode}
              onChange={(e) => set({ mode: e.target.value as typeof m.mode })}
            >
              {(['twist', 'bend', 'taper', 'stretch'] as const).map((mode) => (
                <option key={mode} value={mode}>
                  {mode}
                </option>
              ))}
            </select>
          </label>
          <NumberField label="Angle (rad)" value={m.angle} onChange={(v) => set({ angle: v })} />
          <NumberField label="Factor" value={m.factor} onChange={(v) => set({ factor: v })} />
        </div>
      );
    case 'smooth':
      return (
        <div className="grid grid-cols-2 gap-1">
          <NumberField
            label="Factor"
            step="0.05"
            value={m.factor}
            onChange={(v) => set({ factor: Math.max(0, Math.min(1, v)) })}
          />
          <NumberField
            label="Iterations"
            step="1"
            value={m.iterations}
            onChange={(v) => set({ iterations: Math.max(1, Math.floor(v)) })}
          />
        </div>
      );
    case 'lattice':
      return (
        <div className="grid grid-cols-2 gap-1">
          <label className="block text-xs text-muted-foreground">
            Lattice object
            <select
              className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
              value={m.latticeId ?? ''}
              onChange={(e) => set({ latticeId: e.target.value || null })}
            >
              <option value="">None</option>
              {props.objects
                .filter((candidate) => candidate.kind === 'lattice')
                .map((candidate) => (
                  <option key={candidate.id} value={candidate.id}>
                    {candidate.name}
                  </option>
                ))}
            </select>
          </label>
          <NumberField
            label="Strength"
            step="0.05"
            value={m.strength}
            onChange={(v) => set({ strength: v })}
          />
        </div>
      );
    case 'geometryNodes': {
      const group = props.geometryNodeGroups?.find((g) => g.id === m.groupId);
      return (
        <div className="space-y-1">
          <label className="block text-xs text-muted-foreground">
            Node group
            <select
              className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
              value={m.groupId ?? ''}
              onChange={(e) => set({ groupId: e.target.value || null })}
            >
              <option value="">None (create in Geometry Nodes section)</option>
              {(props.geometryNodeGroups ?? []).map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>
          {(group?.interface.inputs ?? [])
            .filter((socket) => socket.type !== 'geometry')
            .map((socket) => {
              const value = m.inputs[socket.name] ?? socket.default ?? 0;
              return typeof value === 'number' ? (
                <NumberField
                  key={socket.name}
                  label={socket.name}
                  value={value}
                  onChange={(v) => set({ inputs: { ...m.inputs, [socket.name]: v } })}
                />
              ) : typeof value === 'boolean' ? (
                <label key={socket.name} className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={value}
                    onChange={(e) =>
                      set({ inputs: { ...m.inputs, [socket.name]: e.target.checked } })
                    }
                  />
                  {socket.name}
                </label>
              ) : null;
            })}
        </div>
      );
    }
    case 'triangulate':
      return null;
  }
}

/** Modifier + constraint stacks for the active object (parity §3):
 * add menu, reorder, mute, duplicate, apply — server operators. */
export function ModifierConstraintStack(props: Props) {
  const { object } = props;
  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-xs font-medium text-muted-foreground">Modifiers</p>
          <select
            aria-label="Add modifier"
            className="h-7 rounded-md border border-input bg-background px-1 text-xs"
            value=""
            onChange={(e) => {
              if (e.target.value) props.onAddModifier(e.target.value as BlenderModifier['type']);
            }}
          >
            <option value="">+ Add</option>
            {MODIFIER_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>
        {(object.modifiers ?? []).map((modifier) => (
          <div key={modifier.id} className="space-y-1 rounded-md border border-border p-2">
            <div className="flex items-center gap-1">
              <span className="min-w-0 flex-1 truncate text-sm">{modifier.name}</span>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Show in viewport"
                onClick={() =>
                  props.onUpdateModifier({ ...modifier, showViewport: !modifier.showViewport })
                }
              >
                {modifier.showViewport ? (
                  <Eye className="size-3.5" />
                ) : (
                  <EyeOff className="size-3.5" />
                )}
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Move up"
                onClick={() => props.onMoveModifier(modifier.id, 'up')}
              >
                <ArrowUp className="size-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Move down"
                onClick={() => props.onMoveModifier(modifier.id, 'down')}
              >
                <ArrowDown className="size-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Duplicate"
                onClick={() => props.onDuplicateModifier(modifier.id)}
              >
                <Copy className="size-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Remove"
                onClick={() => props.onRemoveModifier(modifier.id)}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
            <ModifierParams
              modifier={modifier}
              geometryNodeGroups={props.geometryNodeGroups}
              objects={props.objects}
              onChange={props.onUpdateModifier}
            />
            <Button
              variant="outline"
              size="sm"
              className="w-full"
              onClick={() => props.onApplyModifier(modifier.id)}
            >
              Apply
            </Button>
          </div>
        ))}
        {(object.modifiers ?? []).length === 0 && (
          <p className="text-xs text-muted-foreground">
            No modifiers. Add Array, Mirror, Subdivision…
          </p>
        )}
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-xs font-medium text-muted-foreground">Constraints</p>
          <select
            aria-label="Add constraint"
            className="h-7 rounded-md border border-input bg-background px-1 text-xs"
            value=""
            onChange={(e) => {
              if (e.target.value) props.onAddConstraint(e.target.value as BlenderConstraintType);
            }}
          >
            <option value="">+ Add</option>
            {CONSTRAINT_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>
        {(object.constraints ?? []).map((constraint) => (
          <div key={constraint.id} className="space-y-1 rounded-md border border-border p-2">
            <div className="flex items-center gap-1">
              <input
                type="checkbox"
                aria-label="Enabled"
                checked={constraint.enabled}
                onChange={(e) =>
                  props.onUpdateConstraint({ ...constraint, enabled: e.target.checked })
                }
              />
              <span className="min-w-0 flex-1 truncate text-sm">{constraint.name}</span>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Move up"
                onClick={() => props.onMoveConstraint(constraint.id, 'up')}
              >
                <ArrowUp className="size-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Move down"
                onClick={() => props.onMoveConstraint(constraint.id, 'down')}
              >
                <ArrowDown className="size-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Remove"
                onClick={() => props.onRemoveConstraint(constraint.id)}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
            {!constraint.type.startsWith('limit') && (
              <label className="block text-xs text-muted-foreground">
                Target
                <select
                  className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                  value={constraint.targetId ?? ''}
                  onChange={(e) =>
                    props.onUpdateConstraint({ ...constraint, targetId: e.target.value || null })
                  }
                >
                  <option value="">None</option>
                  {props.objects
                    .filter((o) => o.id !== object.id)
                    .map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name}
                      </option>
                    ))}
                </select>
              </label>
            )}
            <NumberField
              label="Influence"
              step="0.05"
              value={constraint.influence}
              onChange={(v) =>
                props.onUpdateConstraint({ ...constraint, influence: Math.max(0, Math.min(1, v)) })
              }
            />
          </div>
        ))}
        {(object.constraints ?? []).length === 0 && (
          <p className="text-xs text-muted-foreground">No constraints.</p>
        )}
      </div>
    </div>
  );
}
