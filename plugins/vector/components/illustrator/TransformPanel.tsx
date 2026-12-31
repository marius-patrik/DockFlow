import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@dockflow/lib/components/ui/radio-group';
import { useEffect, useState } from 'react';
import { alignObjects } from '../../functions/illustrator/align-objects';
import type { AlignBounds, AlignMode, AlignTarget } from '../../functions/illustrator/align-system';
import { applyDialogTransform } from '../../functions/illustrator/apply-dialog-transform';
import { applyTransformEach } from '../../functions/illustrator/apply-transform-each';
import { distributeObjects } from '../../functions/illustrator/distribute-objects';
import { loadVectorPreferences } from '../../functions/illustrator/load-vector-preferences';
import type { VectorDocument } from '../../functions/illustrator/model';
import { parseUnitExpression } from '../../functions/illustrator/parse-unit-expression';
import { VECTOR_PREFERENCES_EVENT } from '../../functions/illustrator/preferences';
import { resolveVectorTransformDefaults } from '../../functions/illustrator/resolve-vector-transform-defaults';
import { snapToPixelGrid } from '../../functions/illustrator/snap-to-pixel-grid';
import { transformEachPreview } from '../../functions/illustrator/transform-each-preview';
import { transformFillsOnly } from '../../functions/illustrator/transform-fills-only';
import type { DialogTransform, ReferencePoint } from '../../functions/illustrator/transform-system';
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
  // General preferences seed the transform defaults (scale strokes,
  // pattern tiles, preview bounds) and re-seed live on a preference edit.
  const [scaleStrokes, setScaleStrokes] = useState(
    () => resolveVectorTransformDefaults(loadVectorPreferences()).scaleStrokes,
  );
  const [transformPatternTiles, setTransformPatternTiles] = useState(
    () => resolveVectorTransformDefaults(loadVectorPreferences()).transformPatternTiles,
  );
  const [fillsOnly, setFillsOnly] = useState(false);
  const [random, setRandom] = useState(false);
  const [alignTarget, setAlignTarget] = useState<AlignTarget>('selection');
  const [keyNodeId, setKeyNodeId] = useState('');
  const [alignBoundsMode, setAlignBoundsMode] = useState<AlignBounds>(
    () => resolveVectorTransformDefaults(loadVectorPreferences()).alignBounds,
  );
  useEffect(() => {
    const reload = () => {
      const defaults = resolveVectorTransformDefaults(loadVectorPreferences());
      setScaleStrokes(defaults.scaleStrokes);
      setTransformPatternTiles(defaults.transformPatternTiles);
      setAlignBoundsMode(defaults.alignBounds);
    };
    window.addEventListener(VECTOR_PREFERENCES_EVENT, reload);
    return () => window.removeEventListener(VECTOR_PREFERENCES_EVENT, reload);
  }, []);
  const [pixelGrid, setPixelGrid] = useState(false);
  const [spacing, setSpacing] = useState('10');
  const disabled = selectedIds.length === 0;
  const alignOptions = {
    target: alignTarget,
    keyNodeId: keyNodeId || selectedIds[0],
    bounds: alignBoundsMode,
    pixelGrid,
  };
  const runAlign = (mode: AlignMode, label: string) => {
    const result = alignObjects(doc, selectedIds, mode, alignOptions);
    props.onDoc(result.document);
    props.onStatus(`${label} (${alignTarget})`);
  };
  const runDistribute = (
    axis: 'horizontal' | 'vertical',
    by: 'centres' | 'edges',
    fixedSpacing?: number,
  ) => {
    const result = distributeObjects(doc, selectedIds, axis, {
      ...alignOptions,
      by,
      spacing: fixedSpacing,
    });
    props.onDoc(result.document);
    props.onStatus(
      fixedSpacing !== undefined
        ? `Distribute spacing ${fixedSpacing}`
        : `Distribute ${by} ${axis}`,
    );
  };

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
      transformFills: transformPatternTiles,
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
      <Input
        aria-label={label}
        className="h-7 w-24 rounded border bg-transparent px-1 text-end"
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );
  const button = (label: string, onClick: () => void) => (
    <Button
      variant="ghost"
      size="sm"
      type="button"
      disabled={disabled}
      className="rounded border px-1.5 py-1 text-xs hover:bg-accent disabled:opacity-50"
      onClick={onClick}
    >
      {label}
    </Button>
  );
  const check = (label: string, value: boolean, set: (v: boolean) => void) => (
    <label className="flex items-center gap-1 text-xs">
      <Checkbox checked={value} onCheckedChange={(e) => set(e)} />
      {label}
    </label>
  );

  return (
    <div className="space-y-2">
      <h3 className={panelHeading}>Transform</h3>
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">Reference point</span>
        <RadioGroup
          className="grid grid-cols-3 gap-0.5"
          name="transform-reference-point"
          aria-label="Reference point"
          value={String(referencePoint)}
          onValueChange={(value) => setReferencePoint(Number(value) as ReferencePoint)}
        >
          {([0, 1, 2, 3, 4, 5, 6, 7, 8] as ReferencePoint[]).map((point) => (
            <RadioGroupItem
              key={point}
              value={String(point)}
              aria-label={`Reference point ${point + 1}`}
              className="h-3 w-3"
            />
          ))}
        </RadioGroup>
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
      {check('Transform pattern tiles', transformPatternTiles, setTransformPatternTiles)}
      {check('Pattern/gradient only', fillsOnly, setFillsOnly)}
      <h3 className={panelHeading}>Align</h3>
      <label className="flex items-center justify-between gap-2 text-xs">
        <span className="text-muted-foreground">Align to</span>
        <ChoiceSelect
          aria-label="Align to"
          className="h-7 rounded border bg-transparent px-1"
          value={alignTarget}
          onValueChange={(e) => setAlignTarget(e as AlignTarget)}
        >
          <option value="selection">Selection</option>
          <option value="key-object">Key object</option>
          <option value="artboard">Artboard</option>
        </ChoiceSelect>
      </label>
      {alignTarget === 'key-object' && (
        <label className="flex items-center justify-between gap-2 text-xs">
          <span className="text-muted-foreground">Key object</span>
          <ChoiceSelect
            aria-label="Key object"
            className="h-7 max-w-32 rounded border bg-transparent px-1"
            value={keyNodeId || selectedIds[0] || ''}
            onValueChange={(e) => setKeyNodeId(e)}
          >
            {selectedIds.map((id) => (
              <option key={id} value={id}>
                {doc.nodes.find((n) => n.id === id)?.name ?? id}
              </option>
            ))}
          </ChoiceSelect>
        </label>
      )}
      <label className="flex items-center justify-between gap-2 text-xs">
        <span className="text-muted-foreground">Bounds</span>
        <ChoiceSelect
          aria-label="Align bounds"
          className="h-7 rounded border bg-transparent px-1"
          value={alignBoundsMode}
          onValueChange={(e) => setAlignBoundsMode(e as AlignBounds)}
        >
          <option value="geometric">Geometric</option>
          <option value="preview">Preview (stroke)</option>
          <option value="glyph">Glyph bounds</option>
        </ChoiceSelect>
      </label>
      {check('Align to pixel grid', pixelGrid, setPixelGrid)}
      <div className="flex flex-wrap gap-1">
        {button('Align left', () => runAlign('left', 'Align left'))}
        {button('Align centre', () => runAlign('centre-x', 'Align centre'))}
        {button('Align right', () => runAlign('right', 'Align right'))}
        {button('Align top', () => runAlign('top', 'Align top'))}
        {button('Align middle', () => runAlign('centre-y', 'Align middle'))}
        {button('Align bottom', () => runAlign('bottom', 'Align bottom'))}
      </div>
      <div className="flex flex-wrap gap-1">
        {button('Distribute H centres', () => runDistribute('horizontal', 'centres'))}
        {button('Distribute V centres', () => runDistribute('vertical', 'centres'))}
        {button('Distribute H spacing', () => runDistribute('horizontal', 'edges'))}
        {button('Distribute V spacing', () => runDistribute('vertical', 'edges'))}
      </div>
      {field('Distribute spacing value', spacing, setSpacing)}
      <div className="flex flex-wrap gap-1">
        {button('Distribute H by value', () => runDistribute('horizontal', 'edges', num(spacing)))}
        {button('Distribute V by value', () => runDistribute('vertical', 'edges', num(spacing)))}
        {button('Snap to pixel grid', () => {
          props.onDoc(snapToPixelGrid(doc, selectedIds).document);
          props.onStatus('Snap to pixel grid');
        })}
      </div>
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
