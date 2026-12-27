import { useState } from 'react';
import type { VectorDocument } from '@/lib/illustrator/model';
import {
  applyDialogTransform,
  applyTransformEach,
  type DialogTransform,
  parseUnitExpression,
  type ReferencePoint,
  transformEachPreview,
  transformFillsOnly,
} from '@/lib/illustrator/transform-system';
import { panelHeading } from './panel-controls';

/** Transform dialogs section (parity §14): rotate/reflect/scale/shear/each. */
export function TransformPanel(props: {
  doc: VectorDocument;
  selectedIds: string[];
  onDoc: (doc: VectorDocument) => void;
  onSelect: (ids: string[]) => void;
  onStatus: (status: string) => void;
}) {
  const { doc, selectedIds } = props;
  const [angle, setAngle] = useState('45');
  const [scaleX, setScaleX] = useState('100');
  const [scaleY, setScaleY] = useState('100');
  const [moveX, setMoveX] = useState('10mm');
  const [referencePoint, setReferencePoint] = useState<ReferencePoint>(4);
  const [copy, setCopy] = useState(false);
  const [scaleStrokes, setScaleStrokes] = useState(false);
  const [fillsOnly, setFillsOnly] = useState(false);
  const [random, setRandom] = useState(false);
  const disabled = selectedIds.length === 0;

  const run = (spec: DialogTransform, label: string) => {
    if (fillsOnly) {
      props.onDoc(transformFillsOnly(doc, selectedIds, spec));
      props.onStatus(`${label} (pattern/gradient only)`);
      return;
    }
    const result = applyDialogTransform(doc, selectedIds, spec, {
      referencePoint,
      copy,
      scaleStrokes,
    });
    props.onDoc(result.document);
    props.onSelect(result.nodeIds);
    props.onStatus(copy ? `${label} copy` : label);
  };
  const num = (value: string, base = 100) => parseUnitExpression(value, base) ?? 0;
  const eachOptions = {
    dx: num(moveX),
    rotate: num(angle),
    scaleX: num(scaleX),
    scaleY: num(scaleY),
    random,
    seed: 7,
  };
  const preview = disabled ? null : transformEachPreview(doc, selectedIds, eachOptions);

  const field = (label: string, value: string, set: (v: string) => void) => (
    <label className="flex items-center justify-between gap-2 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <input
        aria-label={label}
        className="h-7 w-24 rounded border bg-transparent px-1 text-right"
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );
  const button = (label: string, onClick: () => void) => (
    <button
      type="button"
      disabled={disabled}
      className="rounded border px-1.5 py-1 text-xs hover:bg-accent disabled:opacity-50"
      onClick={onClick}
    >
      {label}
    </button>
  );
  const check = (label: string, value: boolean, set: (v: boolean) => void) => (
    <label className="flex items-center gap-1 text-xs">
      <input type="checkbox" checked={value} onChange={(e) => set(e.target.checked)} />
      {label}
    </label>
  );

  return (
    <div className="space-y-2">
      <h3 className={panelHeading}>Transform</h3>
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">Reference point</span>
        <fieldset className="grid grid-cols-3 gap-0.5" aria-label="Reference point">
          {([0, 1, 2, 3, 4, 5, 6, 7, 8] as ReferencePoint[]).map((point) => (
            <input
              key={point}
              type="radio"
              name="transform-reference-point"
              aria-label={`Reference point ${point + 1}`}
              className="h-3 w-3"
              checked={referencePoint === point}
              onChange={() => setReferencePoint(point)}
            />
          ))}
        </fieldset>
      </div>
      {field('Angle (deg or expr)', angle, setAngle)}
      {field('Scale X %', scaleX, setScaleX)}
      {field('Scale Y %', scaleY, setScaleY)}
      {field('Move X (unit expr)', moveX, setMoveX)}
      <div className="flex flex-wrap gap-1">
        {button('Rotate', () => run({ kind: 'rotate', angle: num(angle) }, 'Rotate'))}
        {button('Reflect H', () => run({ kind: 'reflect', axis: 'horizontal' }, 'Reflect'))}
        {button('Reflect V', () => run({ kind: 'reflect', axis: 'vertical' }, 'Reflect'))}
        {button('Reflect angle', () =>
          run({ kind: 'reflect', axis: 'angle', angle: num(angle) }, 'Reflect'),
        )}
        {button('Scale', () =>
          run({ kind: 'scale', scaleX: num(scaleX), scaleY: num(scaleY) }, 'Scale'),
        )}
        {button('Shear H', () =>
          run({ kind: 'shear', angle: num(angle), axis: 'horizontal' }, 'Shear'),
        )}
        {button('Shear V', () =>
          run({ kind: 'shear', angle: num(angle), axis: 'vertical' }, 'Shear'),
        )}
        {button('Move', () => run({ kind: 'move', dx: num(moveX), dy: 0 }, 'Move'))}
      </div>
      {check('Copy', copy, setCopy)}
      {check('Scale strokes & effects', scaleStrokes, setScaleStrokes)}
      {check('Pattern/gradient only', fillsOnly, setFillsOnly)}
      <h3 className={panelHeading}>Transform Each</h3>
      {check('Random (seeded)', random, setRandom)}
      {preview && (
        <p className="text-xs text-muted-foreground">
          Preview: {preview.bounds.length} object(s), first{' '}
          {preview.bounds[0]
            ? `${Math.round(preview.bounds[0].width)}×${Math.round(preview.bounds[0].height)}`
            : '—'}
        </p>
      )}
      <div className="flex flex-wrap gap-1">
        {button('Apply each', () => {
          const result = applyTransformEach(doc, selectedIds, { ...eachOptions, copy });
          props.onDoc(result.document);
          props.onSelect(result.nodeIds);
          props.onStatus(copy ? 'Transform Each copy' : 'Transform Each');
        })}
      </div>
    </div>
  );
}
