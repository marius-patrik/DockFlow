import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormErrorSummary, focusFormField, RequiredMark } from '@/components/FormErrorSummary';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { PointCloudOperator, PointCloudPreset } from '@/lib/blender/evaluate-point-cloud';
import { pointCloudStatistics } from '@/lib/blender/evaluate-point-cloud';
import type { BlenderPointCloud, PointAttributeType, Vec3 } from '@/lib/blender/scene-types';
import { collectFormErrors } from '@/lib/form-errors/collect-form-errors';

/** Point cloud properties (slice 13): distribution presets, scatter,
 * per-point position/radius/colour, typed attribute columns
 * (add/delete/fill), display size. Mutations go through the server
 * procedures, the same API agents use over MCP. */
interface Props {
  pointCloud: BlenderPointCloud;
  onUpdatePointCloud: (pointCloud: BlenderPointCloud) => void;
  onPointCloudOperator: (operator: PointCloudOperator) => void;
  onConvertToMesh: () => void;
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
        step={props.step ?? '0.05'}
        value={Number(props.value.toFixed(4))}
        onChange={(e) => props.onChange(Number(e.target.value) || 0)}
      />
    </label>
  );
}

const selectClass = 'h-9 w-full rounded-md border border-input bg-background px-2 text-sm';

export function PointCloudProperties({
  pointCloud,
  onUpdatePointCloud,
  onPointCloudOperator,
  onConvertToMesh,
}: Props) {
  const [pointIndex, setPointIndex] = useState(0);
  const [attributeName, setAttributeName] = useState('');
  const [attributeType, setAttributeType] = useState<PointAttributeType>('float');
  const attributeNameId = useId();
  const { t } = useTranslation();
  const [attributeSubmitted, setAttributeSubmitted] = useState(false);
  const attributeDuplicate = pointCloud.attributes.some(
    (attribute) => attribute.name === attributeName.trim(),
  );
  const attributeErrors = attributeSubmitted
    ? collectFormErrors([
        {
          fieldId: attributeNameId,
          label: 'New attribute',
          message: !attributeName.trim()
            ? t('formFieldRequired')
            : attributeDuplicate
              ? `An attribute named "${attributeName.trim()}" already exists.`
              : null,
        },
      ])
    : [];
  const statistics = pointCloudStatistics(pointCloud);
  const index = Math.min(pointIndex, Math.max(0, pointCloud.points.length - 1));
  const point = pointCloud.points[index];
  const setPointAxis = (axis: number, value: number) => {
    if (!point) return;
    const co = [...point.co] as Vec3;
    co[axis] = value;
    onPointCloudOperator({ type: 'movePoint', index, co });
  };

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">
        Point Cloud · {statistics.pointCount} points · radius {statistics.radius.min.toFixed(3)}…
        {statistics.radius.max.toFixed(3)}
        {statistics.bounds
          ? ` · bounds ${statistics.bounds.min.map((v) => v.toFixed(2)).join(',')} → ${statistics.bounds.max.map((v) => v.toFixed(2)).join(',')}`
          : ''}
      </p>
      <div className="flex flex-wrap gap-1">
        {(['sphere', 'grid', 'box', 'helix'] as PointCloudPreset[]).map((preset) => (
          <Button
            key={preset}
            size="sm"
            variant="outline"
            onClick={() => onPointCloudOperator({ type: 'fillPreset', preset })}
          >
            Fill {preset}
          </Button>
        ))}
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            onPointCloudOperator({ type: 'scatter', preset: 'sphere', count: 250, seed: 7 })
          }
        >
          Scatter 250
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            onPointCloudOperator({
              type: 'addPoint',
              co: [0, 0, 0],
              radius: 0.05,
              color: '#ffffff',
            })
          }
        >
          Add point
        </Button>
        <Button size="sm" variant="outline" onClick={() => onPointCloudOperator({ type: 'clear' })}>
          Clear
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-1">
        <NumberField
          label="Display size"
          step="0.1"
          value={pointCloud.displaySize}
          onChange={(displaySize) => onUpdatePointCloud({ ...pointCloud, displaySize })}
        />
        <NumberField
          label="All radii"
          step="0.01"
          value={statistics.radius.mean}
          onChange={(radius) =>
            onPointCloudOperator({ type: 'setRadius', radius: Math.max(0.001, radius) })
          }
        />
      </div>
      {point && (
        <>
          <div className="grid grid-cols-4 gap-1">
            <NumberField
              label="Point"
              step="1"
              value={index}
              onChange={(value) =>
                setPointIndex(
                  Math.max(0, Math.min(pointCloud.points.length - 1, Math.round(value) || 0)),
                )
              }
            />
            {(['X', 'Y', 'Z'] as const).map((label, axis) => (
              <NumberField
                key={label}
                label={label}
                value={point.co[axis] as number}
                onChange={(value) => setPointAxis(axis, value)}
              />
            ))}
          </div>
          <div className="flex flex-wrap gap-1">
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                onPointCloudOperator({ type: 'duplicatePoint', index, offset: [0.2, 0, 0] })
              }
            >
              Duplicate point
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => onPointCloudOperator({ type: 'deletePoint', index })}
            >
              Delete point
            </Button>
          </div>
        </>
      )}
      <p className="text-xs font-medium text-muted-foreground">
        Attributes
        {statistics.attributes.length > 0
          ? `: ${statistics.attributes.map((a) => `${a.name} (${a.type})`).join(' · ')}`
          : ' (none)'}
      </p>
      <div className="grid grid-cols-2 gap-1">
        <label htmlFor={attributeNameId} className="block text-xs text-muted-foreground">
          New attribute
          <RequiredMark />
          <Input
            id={attributeNameId}
            value={attributeName}
            onChange={(e) => setAttributeName(e.target.value)}
            placeholder="name"
            aria-required
            aria-invalid={attributeErrors.length > 0 || undefined}
            aria-describedby={attributeErrors.length > 0 ? `${attributeNameId}-error` : undefined}
          />
        </label>
        <label className="block text-xs text-muted-foreground">
          Type
          <select
            className={selectClass}
            value={attributeType}
            onChange={(e) => setAttributeType(e.target.value as PointAttributeType)}
          >
            <option value="float">Float</option>
            <option value="int">Integer</option>
            <option value="bool">Boolean</option>
            <option value="vector">Vector</option>
            <option value="color">Colour</option>
          </select>
        </label>
      </div>
      <FormErrorSummary errors={attributeErrors} />
      {attributeErrors[0] ? (
        <p id={`${attributeNameId}-error`} className="text-xs text-destructive">
          {attributeErrors[0].message}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            setAttributeSubmitted(true);
            if (!attributeName.trim() || attributeDuplicate) {
              focusFormField(attributeNameId);
              return;
            }
            onPointCloudOperator({
              type: 'addAttribute',
              name: attributeName.trim(),
              attributeType,
            });
            setAttributeName('');
            setAttributeSubmitted(false);
          }}
        >
          Add attribute
        </Button>
        {pointCloud.attributes.map((attribute) => (
          <Button
            key={attribute.name}
            size="sm"
            variant="outline"
            onClick={() => onPointCloudOperator({ type: 'deleteAttribute', name: attribute.name })}
          >
            Delete {attribute.name}
          </Button>
        ))}
      </div>
      <Button size="sm" variant="outline" onClick={onConvertToMesh}>
        Convert to mesh
      </Button>
    </div>
  );
}
