import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { MetaballOperator } from '@/lib/blender/evaluate-metaball';
import { metaballStatistics } from '@/lib/blender/evaluate-metaball';
import type {
  BlenderMetaball,
  BlenderMetaballElement,
  MetaballElementType,
  Vec3,
} from '@/lib/blender/scene-types';

/** Metaball properties (slice 8): threshold/resolution/display for
 * the family basis, per-element type/position/radius/stiffness/size/
 * negative, and the element operators. Mutations go through the
 * server procedures, the same API agents use over MCP. */
interface Props {
  metaball: BlenderMetaball;
  /** Family role readout: basis name + member count when shared. */
  familyNote: string | null;
  onUpdateMetaball: (metaball: BlenderMetaball) => void;
  onMetaballOperator: (operator: MetaballOperator) => void;
  onConvertToMesh: () => void;
}

const ELEMENT_TYPES: MetaballElementType[] = ['ball', 'capsule', 'plane', 'ellipsoid', 'cube'];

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
        step={props.step ?? '0.05'}
        value={Number(props.value.toFixed(4))}
        onChange={(e) => props.onChange(Number(e.target.value) || 0)}
      />
    </label>
  );
}

export function MetaballProperties({
  metaball,
  familyNote,
  onUpdateMetaball,
  onMetaballOperator,
  onConvertToMesh,
}: Props) {
  const [elementIndex, setElementIndex] = useState(0);
  const index = Math.min(elementIndex, metaball.elements.length - 1);
  const element = metaball.elements[index] as BlenderMetaballElement;
  const statistics = metaballStatistics(metaball);
  const set = (patch: Partial<BlenderMetaball>) => onUpdateMetaball({ ...metaball, ...patch });
  const setElement = (patch: Partial<BlenderMetaballElement>) =>
    set({
      elements: metaball.elements.map((candidate, i) =>
        i === index ? { ...candidate, ...patch } : candidate,
      ),
    });
  const setVec = (field: 'co' | 'size' | 'rotation', axis: number, value: number) => {
    const next = [...element[field]] as Vec3;
    next[axis] = value;
    setElement({ [field]: next });
  };

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">
        Metaball · {statistics.elements} element{statistics.elements === 1 ? '' : 's'} · volume{' '}
        {statistics.volume.toFixed(3)} · {statistics.faces} faces
        {familyNote ? ` · ${familyNote}` : ''}
      </p>
      <div className="grid grid-cols-2 gap-1">
        <NumberField
          label="Threshold"
          value={metaball.threshold}
          onChange={(threshold) => set({ threshold: Math.max(0.01, threshold) })}
        />
        <NumberField
          label="Resolution"
          step="0.01"
          value={metaball.resolution}
          onChange={(resolution) =>
            set({ resolution: Math.max(0.01, Math.min(1, resolution || 0.08)) })
          }
        />
        <NumberField
          label="Render resolution"
          step="0.01"
          value={metaball.renderResolution}
          onChange={(renderResolution) =>
            set({ renderResolution: Math.max(0.01, Math.min(1, renderResolution || 0.04)) })
          }
        />
        <label className="block text-xs text-muted-foreground">
          Display
          <select
            aria-label="Metaball display"
            className="mt-0.5 w-full rounded-md border border-border bg-background px-1 py-1 text-xs"
            value={metaball.display}
            onChange={(e) => set({ display: e.target.value as BlenderMetaball['display'] })}
          >
            <option value="mesh">Mesh</option>
            <option value="wire">Wire</option>
            <option value="bounds">Bounds</option>
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <span className="text-xs text-muted-foreground">Element</span>
        <select
          aria-label="Active element"
          className="rounded-md border border-border bg-background px-1 py-0.5 text-xs"
          value={index}
          onChange={(e) => setElementIndex(Number(e.target.value))}
        >
          {metaball.elements.map((candidate, i) => (
            <option key={candidate.id ?? `${candidate.type}-${i}`} value={i}>
              Element {i + 1} ({candidate.type}
              {candidate.negative ? ', negative' : ''})
            </option>
          ))}
        </select>
        <select
          aria-label="Element type"
          className="rounded-md border border-border bg-background px-1 py-0.5 text-xs"
          value={element.type}
          onChange={(e) =>
            onMetaballOperator({
              type: 'setElementType',
              elementIndex: index,
              elementType: e.target.value as MetaballElementType,
            })
          }
        >
          {ELEMENT_TYPES.map((type) => (
            <option key={type} value={type}>
              {type.replace(/^./, (c) => c.toUpperCase())}
            </option>
          ))}
        </select>
      </div>
      <div className="grid grid-cols-3 gap-1">
        {(['co', 'size', 'rotation'] as const).map((field) =>
          element[field].map((value, axis) => (
            <NumberField
              key={`${field}-${'XYZ'[axis]}`}
              label={`${field === 'co' ? 'Pos' : field === 'size' ? 'Size' : 'Rot'} ${'XYZ'[axis]}`}
              value={value}
              onChange={(next) => setVec(field, axis, next)}
            />
          )),
        )}
        <NumberField
          label="Radius"
          value={element.radius}
          onChange={(radius) => setElement({ radius: Math.max(0.01, radius) })}
        />
        <NumberField
          label="Stiffness"
          value={element.stiffness}
          onChange={(stiffness) =>
            setElement({ stiffness: Math.max(0.01, Math.min(10, stiffness)) })
          }
        />
      </div>
      <div className="flex flex-wrap gap-1">
        <Button
          variant="ghost"
          size="sm"
          aria-pressed={element.negative}
          onClick={() => setElement({ negative: !element.negative })}
        >
          Negative {element.negative ? 'on' : 'off'}
        </Button>
        {ELEMENT_TYPES.map((type) => (
          <Button
            key={type}
            variant="ghost"
            size="sm"
            onClick={() => onMetaballOperator({ type: 'addElement', elementType: type })}
          >
            + {type.replace(/^./, (c) => c.toUpperCase())}
          </Button>
        ))}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onMetaballOperator({ type: 'duplicateElement', elementIndex: index })}
        >
          Duplicate
        </Button>
        <Button
          variant="ghost"
          size="sm"
          disabled={metaball.elements.length <= 1}
          onClick={() => {
            onMetaballOperator({ type: 'deleteElement', elementIndex: index });
            setElementIndex(0);
          }}
        >
          Delete
        </Button>
        <Button variant="ghost" size="sm" onClick={onConvertToMesh}>
          Convert to mesh
        </Button>
      </div>
    </div>
  );
}
