import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumericInput } from '@/components/NumericInput';
import { Button } from '@/components/ui/button';
import {
  bridgeForm,
  clearFormSymmetry,
  editForm,
  FORM_CONVERT_TARGETS,
  FORM_DISPLAY_MODES,
  FORM_PRIMITIVES,
  FORM_SELECTION_MODES,
  FORM_SYMMETRY_PLANES,
  fillFormHole,
  formBrowser,
  formFromFaceGrid,
  formPrimitive,
  insertFormEdge,
  insertFormPoint,
  pullForm,
  resolveForm,
  setFormCrease,
  subdivideForm,
  thickenForm,
  validateForm,
  weldFormVertices,
} from '@/lib/cad/form';
import type {
  CadDesign,
  CadFormBody,
  CadFormConvertTarget,
  CadFormDisplayMode,
  CadFormFeature,
  CadFormOperation,
  CadFormPrimitive,
  CadFormSelectionMode,
} from '@/lib/cad-types';

/**
 * Form / T-spline sculpting sidebar section (Fusion parity §6,
 * slice 33): primitive control net with editable size/segments,
 * display + selection modes, edit triad with soft falloff, mirror
 * symmetry, crease, thicken and finish-form conversion. Readouts
 * from the shared engine (cad.form.* mirrors it server-side).
 * Appending an operation to the last form feature reopens its
 * sculpt session in the timeline. The body sculpting subsection
 * edits the stored control net directly: primitives, edit-form
 * triad with soft falloff, topology operations, symmetry,
 * thicken/pull, display modes, finish solid/surface. Engine
 * mirrors cad.form.* procedures.
 * sculpt session in the timeline.
 */
function FormOperationsSection({
  design,
  onChange,
}: {
  design: CadDesign;
  onChange: (design: CadDesign) => void;
}) {
  const { t } = useTranslation();
  const [primitive, setPrimitive] = useState<CadFormPrimitive>('quadball');
  const [sizeX, setSizeX] = useState(60);
  const [sizeY, setSizeY] = useState(60);
  const [sizeZ, setSizeZ] = useState(60);
  const [segmentsU, setSegmentsU] = useState(4);
  const [segmentsV, setSegmentsV] = useState(4);
  const [displayMode, setDisplayMode] = useState<CadFormDisplayMode>('smoothBox');
  const [selectionMode, setSelectionMode] = useState<CadFormSelectionMode>('vertex');
  const [selectionIndex, setSelectionIndex] = useState(0);
  const [editZ, setEditZ] = useState(10);
  const [falloff, setFalloff] = useState(25);
  const [symmetry, setSymmetry] = useState<string>('none');
  const [crease, setCrease] = useState(false);
  const [thicken, setThicken] = useState(0);
  const [convert, setConvert] = useState<CadFormConvertTarget>('solid');

  const operations: CadFormOperation[] = [];
  if (symmetry !== 'none') {
    operations.push({
      op: 'symmetry',
      plane: symmetry as (typeof FORM_SYMMETRY_PLANES)[number],
      offset: 0,
    });
  }
  if (crease) operations.push({ op: 'crease', edges: [[0, 1]] });
  if (thicken > 0) operations.push({ op: 'thicken', thickness: thicken, direction: 'outside' });
  operations.push({ op: 'convert', target: convert });

  const feature: CadFormFeature = {
    id: 'form-preview',
    kind: 'form',
    name: t('cadForm.form'),
    primitive,
    size: [sizeX, sizeY, sizeZ],
    segments: [segmentsU, segmentsV],
    displayMode,
    selectionMode,
    operations,
    operation: 'new',
  };
  const resolved = resolveForm(feature);
  const { analysis } = resolved;
  const lastForm = [...design.features]
    .reverse()
    .find((f): f is CadFormFeature => f.kind === 'form');
  const appendOperation = (operation: CadFormOperation) => {
    if (!lastForm) return;
    onChange({
      ...design,
      features: design.features.map((f) =>
        f.id === lastForm.id && f.kind === 'form'
          ? { ...f, operations: [...(f.operations ?? []), operation] }
          : f,
      ),
    });
  };

  const selectClass = 'h-8 w-full rounded-md border border-input bg-background px-2 text-sm';
  return (
    <div>
      <div className="mb-1 text-xs font-medium text-muted-foreground">{t('cadForm.title')}</div>
      <p className="mb-2 text-xs text-muted-foreground">{t('cadForm.hint')}</p>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs">
          {t('cadForm.primitive')}
          <select
            className={selectClass}
            value={primitive}
            onChange={(e) => setPrimitive(e.target.value as CadFormPrimitive)}
          >
            {FORM_PRIMITIVES.map((v) => (
              <option key={v} value={v}>
                {t(`cadForm.prim_${v}`)}
              </option>
            ))}
          </select>
        </label>
          {t('cadForm.displayMode')}
            value={displayMode}
            onChange={(e) => setDisplayMode(e.target.value as CadFormDisplayMode)}
            {FORM_DISPLAY_MODES.map((v) => (
                {t(`cadForm.display_${v}`)}
        <label className="text-xs" htmlFor="cad-form-size-x">
          {t('cadForm.sizeX')}
          <NumericInput id="cad-form-size-x" value={sizeX} min={0} onChange={setSizeX} />
        <label className="text-xs" htmlFor="cad-form-size-y">
          {t('cadForm.sizeY')}
          <NumericInput id="cad-form-size-y" value={sizeY} min={0} onChange={setSizeY} />
        <label className="text-xs" htmlFor="cad-form-size-z">
          {t('cadForm.sizeZ')}
          <NumericInput id="cad-form-size-z" value={sizeZ} min={0} onChange={setSizeZ} />
        <label className="text-xs">
          <select
            className={selectClass}
          >
              <option key={v} value={v}>
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs" htmlFor="cad-form-segments-u">
          {t('cadForm.segmentsU')}
          <NumericInput
            id="cad-form-segments-u"
            value={segmentsU}
            min={1}
            onChange={setSegmentsU}
          />
        <label className="text-xs" htmlFor="cad-form-segments-v">
          {t('cadForm.segmentsV')}
            id="cad-form-segments-v"
            value={segmentsV}
            onChange={setSegmentsV}
          {t('cadForm.selectionMode')}
            value={selectionMode}
            onChange={(e) => setSelectionMode(e.target.value as CadFormSelectionMode)}
            {FORM_SELECTION_MODES.map((v) => (
                {t(`cadForm.sel_${v}`)}
        <label className="text-xs" htmlFor="cad-form-selection">
          {t('cadForm.selectionIndex')}
            id="cad-form-selection"
            value={selectionIndex}
            min={0}
            onChange={setSelectionIndex}
        <label className="text-xs" htmlFor="cad-form-edit-z">
          {t('cadForm.editZ')}
          <NumericInput id="cad-form-edit-z" value={editZ} onChange={setEditZ} />
        <label className="text-xs" htmlFor="cad-form-falloff">
          {t('cadForm.falloff')}
          <NumericInput id="cad-form-falloff" value={falloff} min={0} onChange={setFalloff} />
          {t('cadForm.symmetryPlane')}
            value={symmetry}
            onChange={(e) => setSymmetry(e.target.value)}
            <option value="none">{t('cadForm.sym_none')}</option>
            {FORM_SYMMETRY_PLANES.map((v) => (
                {v}
        <label className="text-xs" htmlFor="cad-form-thicken">
          {t('cadForm.thicken')}
          <NumericInput id="cad-form-thicken" value={thicken} min={0} onChange={setThicken} />
          {t('cadForm.convertTarget')}
            value={convert}
            onChange={(e) => setConvert(e.target.value as CadFormConvertTarget)}
            {FORM_CONVERT_TARGETS.map((v) => (
                {t(`cadForm.convert_${v}`)}
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" checked={crease} onChange={(e) => setCrease(e.target.checked)} />
          {t('cadForm.creaseFirstEdge')}
        </label>
          <NumericInput
            min={1}
          />
        <label className="text-xs">
          <select
            className={selectClass}
          >
              <option key={v} value={v}>
              </option>
            ))}
          </select>
        <label className="text-xs" htmlFor="cad-form-op-selection">
            id="cad-form-op-selection"
        <label className="text-xs" htmlFor="cad-form-op-falloff">
          <NumericInput id="cad-form-op-falloff" value={falloff} min={0} onChange={setFalloff} />
        <label className="text-xs" htmlFor="cad-form-op-thicken">
          <NumericInput id="cad-form-op-thicken" value={thicken} min={0} onChange={setThicken} />
      </div>
      <div className="mt-2 text-xs text-muted-foreground">
        {t('cadForm.vertices')}: {analysis.vertexCount} · {t('cadForm.faces')}: {analysis.faceCount}{' '}
        · {analysis.closed ? t('cadForm.closed') : t('cadForm.open')} · {t('cadForm.volume')}:{' '}
        {analysis.volume.toFixed(1)} mm³ · {t('cadForm.area')}: {analysis.area.toFixed(1)} mm² ·{' '}
        {t('cadForm.starPoints')}: {analysis.starPoints.length} · {t('cadForm.tJunctions')}:{' '}
        {analysis.tJunctions.length} · {t('cadForm.selfIntersections')}:{' '}
        {analysis.selfIntersections.length}
        {resolved.warnings.length > 0 && <div>{resolved.warnings.join('; ')}</div>}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button
          size="sm"
          onClick={() =>
            onChange({
              ...design,
              features: [
                ...design.features,
                {
                  ...feature,
                  id: `form-${design.features.filter((f) => f.kind === 'form').length + 1}-${Date.now().toString(36)}`,
                  name: `${t('cadForm.form')} ${t(`cadForm.prim_${primitive}`)}`,
                },
              ],
            })
          }
        >
          {t('cadForm.addForm')}
        </Button>
          variant="outline"
          disabled={!lastForm}
        <Button
          size="sm"
          onClick={() =>
            appendOperation({
              op: 'edit',
              selection: [selectionIndex],
              selectionMode,
              translation: [0, 0, editZ],
              falloffRadius: falloff,
          {t('cadForm.appendEdit')}
          onClick={() => appendOperation({ op: 'subdivide' })}
          {t('cadForm.subdivideLast')}
          onClick={() => appendOperation({ op: 'fillHole' })}
          {t('cadForm.fillHoleLast')}
    </div>
  );
}
            })
          }
        >
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!lastForm}
      </div>

/**
 * Form / T-spline sculpting sidebar section (Fusion parity §6,
 * slice 33): primitives, edit-form triad with soft falloff,
 * topology operations, symmetry, thicken/pull, display modes,
 * finish solid/surface. Engine mirrors cad.form.* procedures.
 */
function FormBodySection({
  design,
  onChange,
}: {
  design: CadDesign;
  onChange: (design: CadDesign) => void;
}) {
  const { t } = useTranslation();
  const [primitive, setPrimitive] = useState<CadFormPrimitive>('quadball');
  const [sizeX, setSizeX] = useState(60);
  const [sizeY, setSizeY] = useState(60);
  const [sizeZ, setSizeZ] = useState(60);
  const [segmentsU, setSegmentsU] = useState(4);
  const [segmentsV, setSegmentsV] = useState(4);
  const [displayMode, setDisplayMode] = useState<CadFormDisplayMode>('smoothBox');
  const [selectionMode, setSelectionMode] = useState<CadFormSelectionMode>('vertex');
  const [selectionIndex, setSelectionIndex] = useState(0);
  const [editZ, setEditZ] = useState(10);
  const [falloff, setFalloff] = useState(25);
  const [symmetry, setSymmetry] = useState<string>('none');
  const [crease, setCrease] = useState(false);
  const [thicken, setThicken] = useState(0);
  const [convert, setConvert] = useState<CadFormConvertTarget>('solid');

  const operations: CadFormOperation[] = [];
  if (symmetry !== 'none') {
    operations.push({
      op: 'symmetry',
      plane: symmetry as (typeof FORM_SYMMETRY_PLANES)[number],
      offset: 0,
    });
  }
  if (crease) operations.push({ op: 'crease', edges: [[0, 1]] });
  if (thicken > 0) operations.push({ op: 'thicken', thickness: thicken, direction: 'outside' });
  operations.push({ op: 'convert', target: convert });

  const feature: CadFormFeature = {
    id: 'form-preview',
    kind: 'form',
    name: t('cadForm.form'),
    primitive,
    size: [sizeX, sizeY, sizeZ],
    segments: [segmentsU, segmentsV],
    displayMode,
    selectionMode,
    operations,
    body: formPrimitive(primitive, Math.max(sizeX, sizeY, sizeZ), segmentsU).body,
    finish: convert,
    thickenMm: thicken || undefined,
    subdivision: 1,
    operation: 'new',
  };
  const resolved = resolveForm(feature);
  const { analysis } = resolved;
  const lastForm = [...design.features]
    .reverse()
    .find((f): f is CadFormFeature => f.kind === 'form');
  const appendOperation = (operation: CadFormOperation) => {
    if (!lastForm) return;
    onChange({
      ...design,
      features: design.features.map((f) =>
        f.id === lastForm.id && f.kind === 'form'
          ? { ...f, operations: [...(f.operations ?? []), operation] }
          : f,
      ),
    });
  };

  const [bodyPrimitive, setBodyPrimitive] = useState<CadFormPrimitive>('box');
  const [bodySize, setBodySize] = useState(40);
  const [bodySegments, setBodySegments] = useState(2);
  const [draft, setDraft] = useState<CadFormBody>(
    () => lastForm?.body ?? formPrimitive('box', 40, 2).body,
  );
  const [mode, setMode] = useState<CadFormSelectionMode>('vertex');
  const [selectionId, setSelectionId] = useState(0);
  const [lift, setLift] = useState(10);
  const [rotateDeg, setRotateDeg] = useState(0);
  const [scaleFactor, setScaleFactor] = useState(1);
  const [bodyFalloff, setBodyFalloff] = useState(0);
  const [finish, setFinish] = useState<'solid' | 'surface'>('solid');
  const [thickenMm, setThickenMm] = useState(0);
  const [notice, setNotice] = useState('');
  const validation = validateForm(draft);
  const browser = formBrowser(design.features as Array<Record<string, unknown>>);
  const commitDraft = (body: CadFormBody, warnings: string[] = []) => {
    setDraft(body);
    setNotice(warnings.join('; '));
    if (lastForm) {
      onChange({
        ...design,
        features: design.features.map((feature) =>
          feature.id === lastForm.id && feature.kind === 'form'
            ? { ...feature, body, finish, thickenMm: thickenMm || undefined }
            : feature,
        ),
      });
    }
  };
  const addFeature = (body: CadFormBody) => {
    setDraft(body);
    onChange({
      ...design,
      features: [
        ...design.features,
        {
          id: `form-${design.features.filter((f) => f.kind === 'form').length + 1}-${Date.now().toString(36)}`,
          kind: 'form',
          name: t('cadForm.formBody'),
          primitive: bodyPrimitive,
          size: [bodySize, bodySize, bodySize],
          segments: [bodySegments, bodySegments],
          displayMode: draft.displayMode ?? 'smoothBox',
          selectionMode: mode,
          operations: [],
          body,
          finish,
          thickenMm: thickenMm || undefined,
          subdivision: 1,
          operation: 'new',
        },
      ],
    });
  };
  const apply = (result: { body: CadFormBody; warnings: string[] }) =>
    commitDraft(result.body, result.warnings);

  const selectClass = 'h-8 w-full rounded-md border border-input bg-background px-2 text-sm';
  return (
    <div>
      <div className="mb-1 text-xs font-medium text-muted-foreground">{t('cadForm.title')}</div>
      <p className="mb-2 text-xs text-muted-foreground">{t('cadForm.hint')}</p>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs">
          {t('cadForm.primitive')}
          <select
            className={selectClass}
            value={primitive}
            onChange={(e) => setPrimitive(e.target.value as CadFormPrimitive)}
          >
            {FORM_PRIMITIVES.map((v) => (
              <option key={v} value={v}>
                {t(`cadForm.prim_${v}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs">
          {t('cadForm.displayMode')}
          <select
            className={selectClass}
            value={displayMode}
            onChange={(e) => setDisplayMode(e.target.value as CadFormDisplayMode)}
          >
            {FORM_DISPLAY_MODES.map((v) => (
              <option key={v} value={v}>
                {t(`cadForm.display_${v}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs" htmlFor="cad-form-size-x">
          {t('cadForm.sizeX')}
          <NumericInput id="cad-form-size-x" value={sizeX} min={0} onChange={setSizeX} />
        </label>
        <label className="text-xs" htmlFor="cad-form-size-y">
          {t('cadForm.sizeY')}
          <NumericInput id="cad-form-size-y" value={sizeY} min={0} onChange={setSizeY} />
        </label>
        <label className="text-xs" htmlFor="cad-form-size-z">
          {t('cadForm.sizeZ')}
          <NumericInput id="cad-form-size-z" value={sizeZ} min={0} onChange={setSizeZ} />
        </label>
        <label className="text-xs" htmlFor="cad-form-segments-u">
          {t('cadForm.segmentsU')}
          <NumericInput
            id="cad-form-segments-u"
            value={segmentsU}
            min={1}
            onChange={setSegmentsU}
          />
        </label>
        <label className="text-xs" htmlFor="cad-form-segments-v">
          {t('cadForm.segmentsV')}
          <NumericInput
            id="cad-form-segments-v"
            value={segmentsV}
            min={1}
            onChange={setSegmentsV}
          />
        </label>
        <label className="text-xs">
          {t('cadForm.selectionMode')}
          <select
            className={selectClass}
            value={selectionMode}
            onChange={(e) => setSelectionMode(e.target.value as CadFormSelectionMode)}
          >
            {FORM_SELECTION_MODES.map((v) => (
              <option key={v} value={v}>
                {t(`cadForm.sel_${v}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs" htmlFor="cad-form-selection">
          {t('cadForm.selectionIndex')}
          <NumericInput
            id="cad-form-selection"
            value={selectionIndex}
            min={0}
            onChange={setSelectionIndex}
          />
        </label>
        <label className="text-xs" htmlFor="cad-form-edit-z">
          {t('cadForm.editZ')}
          <NumericInput id="cad-form-edit-z" value={editZ} onChange={setEditZ} />
        </label>
        <label className="text-xs" htmlFor="cad-form-falloff">
          {t('cadForm.falloff')}
          <NumericInput id="cad-form-falloff" value={falloff} min={0} onChange={setFalloff} />
        </label>
        <label className="text-xs">
          {t('cadForm.symmetryPlane')}
          <select
            className={selectClass}
            value={symmetry}
            onChange={(e) => setSymmetry(e.target.value)}
          >
            <option value="none">{t('cadForm.sym_none')}</option>
            {FORM_SYMMETRY_PLANES.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs" htmlFor="cad-form-thicken">
          {t('cadForm.thicken')}
          <NumericInput id="cad-form-thicken" value={thicken} min={0} onChange={setThicken} />
        </label>
        <label className="text-xs">
          {t('cadForm.convertTarget')}
          <select
            className={selectClass}
            value={convert}
            onChange={(e) => setConvert(e.target.value as CadFormConvertTarget)}
          >
            {FORM_CONVERT_TARGETS.map((v) => (
              <option key={v} value={v}>
                {t(`cadForm.convert_${v}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" checked={crease} onChange={(e) => setCrease(e.target.checked)} />
          {t('cadForm.creaseFirstEdge')}
        </label>
      </div>
      <div className="mt-2 text-xs text-muted-foreground">
        {t('cadForm.vertices')}: {analysis.vertexCount} · {t('cadForm.faces')}: {analysis.faceCount}{' '}
        · {analysis.closed ? t('cadForm.closed') : t('cadForm.open')} · {t('cadForm.volume')}:{' '}
        {analysis.volume.toFixed(1)} mm³ · {t('cadForm.area')}: {analysis.area.toFixed(1)} mm² ·{' '}
        {t('cadForm.starPoints')}: {analysis.starPoints.length} · {t('cadForm.tJunctions')}:{' '}
        {analysis.tJunctions.length} · {t('cadForm.selfIntersections')}:{' '}
        {analysis.selfIntersections.length}
        {resolved.warnings.length > 0 && <div>{resolved.warnings.join('; ')}</div>}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button
          size="sm"
          onClick={() =>
            onChange({
              ...design,
              features: [
                ...design.features,
                {
                  ...feature,
                  id: `form-${design.features.filter((f) => f.kind === 'form').length + 1}-${Date.now().toString(36)}`,
                  name: `${t('cadForm.form')} ${t(`cadForm.prim_${primitive}`)}`,
                },
              ],
            })
          }
        >
          {t('cadForm.addForm')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!lastForm}
          onClick={() =>
            appendOperation({
              op: 'edit',
              selection: [selectionIndex],
              selectionMode,
              translation: [0, 0, editZ],
              falloffRadius: falloff,
            })
          }
        >
          {t('cadForm.appendEdit')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!lastForm}
          onClick={() => appendOperation({ op: 'subdivide' })}
        >
          {t('cadForm.subdivideLast')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!lastForm}
          onClick={() => appendOperation({ op: 'fillHole' })}
        >
          {t('cadForm.fillHoleLast')}
        </Button>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <label className="text-xs">
          {t('cadForm.primitive')}
          <select
            className={selectClass}
            value={bodyPrimitive}
            onChange={(e) => setBodyPrimitive(e.target.value as CadFormPrimitive)}
          >
            {FORM_PRIMITIVES.map((value) => (
              <option key={value} value={value}>
                {t(`cadForm.primitive_${value}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs" htmlFor="cad-form-size">
          {t('cadForm.size')}
          <NumericInput id="cad-form-size" value={bodySize} min={1} onChange={setBodySize} />
        </label>
        <label className="text-xs" htmlFor="cad-form-segments">
          {t('cadForm.segments')}
          <NumericInput
            id="cad-form-segments"
            value={bodySegments}
            min={1}
            onChange={setBodySegments}
          />
        </label>
        <label className="text-xs">
          {t('cadForm.displayMode')}
          <select
            className={selectClass}
            value={draft.displayMode ?? 'smoothBox'}
            onChange={(e) =>
              commitDraft({ ...draft, displayMode: e.target.value as CadFormDisplayMode })
            }
          >
            {FORM_DISPLAY_MODES.map((value) => (
              <option key={value} value={value}>
                {t(`cadForm.display_${value}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs">
          {t('cadForm.selectionMode')}
          <select
            className={selectClass}
            value={mode}
            onChange={(e) => setMode(e.target.value as CadFormSelectionMode)}
          >
            {FORM_SELECTION_MODES.map((value) => (
              <option key={value} value={value}>
                {t(`cadForm.selection_${value}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs" htmlFor="cad-form-selection-id">
          {t('cadForm.selectionId')}
          <NumericInput
            id="cad-form-selection-id"
            value={selectionId}
            min={0}
            onChange={setSelectionId}
          />
        </label>
        <label className="text-xs" htmlFor="cad-form-lift">
          {t('cadForm.lift')}
          <NumericInput id="cad-form-lift" value={lift} onChange={setLift} />
        </label>
        <label className="text-xs" htmlFor="cad-form-rotate">
          {t('cadForm.rotate')}
          <NumericInput id="cad-form-rotate" value={rotateDeg} onChange={setRotateDeg} />
        </label>
        <label className="text-xs" htmlFor="cad-form-scale">
          {t('cadForm.scale')}
          <NumericInput
            id="cad-form-scale"
            value={scaleFactor}
            min={0.1}
            step={0.1}
            onChange={setScaleFactor}
          />
        </label>
        <label className="text-xs" htmlFor="cad-form-body-falloff">
          {t('cadForm.falloff')}
          <NumericInput
            id="cad-form-body-falloff"
            value={bodyFalloff}
            min={0}
            onChange={setBodyFalloff}
          />
        </label>
        <label className="text-xs">
          {t('cadForm.finish')}
          <select
            className={selectClass}
            value={finish}
            onChange={(e) => setFinish(e.target.value as 'solid' | 'surface')}
          >
            <option value="solid">{t('cadForm.finish_solid')}</option>
            <option value="surface">{t('cadForm.finish_surface')}</option>
          </select>
        </label>
        <label className="text-xs" htmlFor="cad-form-body-thicken">
          {t('cadForm.thicken')}
          <NumericInput
            id="cad-form-body-thicken"
            value={thickenMm}
            min={0}
            onChange={setThickenMm}
          />
        </label>
      </div>
      <div className="mt-2 text-xs text-muted-foreground">
        {t('cadForm.readout', {
          vertices: validation.vertices,
          faces: validation.faces,
          state: validation.closed ? t('cadForm.closed') : t('cadForm.open'),
          bodies: browser.length,
        })}
        {validation.warnings.length > 0 && <div>{validation.warnings.join('; ')}</div>}
        {notice && <div>{notice}</div>}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button
          size="sm"
          onClick={() => addFeature(formPrimitive(bodyPrimitive, bodySize, bodySegments).body)}
        >
          {t('cadForm.addPrimitive')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            apply(
              editForm(draft, {
                mode,
                ids: [selectionId],
                translate: [0, 0, lift],
                rotateDeg,
                scaleFactor,
                falloffMm: bodyFalloff,
              }),
            )
          }
        >
          {t('cadForm.edit')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => apply(insertFormEdge(draft, selectionId))}
        >
          {t('cadForm.insertEdge')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => apply(insertFormPoint(draft, selectionId))}
        >
          {t('cadForm.insertPoint')}
        </Button>
        <Button size="sm" variant="outline" onClick={() => commitDraft(subdivideForm(draft, 1))}>
          {t('cadForm.subdivide')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => apply(bridgeForm(draft, selectionId, selectionId + 1))}
        >
          {t('cadForm.bridge')}
        </Button>
        <Button size="sm" variant="outline" onClick={() => apply(fillFormHole(draft))}>
          {t('cadForm.fillHole')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => apply(setFormCrease(draft, selectionId, true))}
        >
          {t('cadForm.crease')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => apply(setFormCrease(draft, selectionId, false))}
        >
          {t('cadForm.uncrease')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => apply(weldFormVertices(draft, selectionId, selectionId + 1))}
        >
          {t('cadForm.weld')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => commitDraft({ ...draft, symmetry: { kind: 'mirror', plane: 'YZ' } })}
        >
          {t('cadForm.mirrorSymmetry')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            commitDraft({ ...draft, symmetry: { kind: 'circular', axis: 'z', count: 4 } })
          }
        >
          {t('cadForm.circularSymmetry')}
        </Button>
        <Button size="sm" variant="outline" onClick={() => commitDraft(clearFormSymmetry(draft))}>
          {t('cadForm.clearSymmetry')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => apply(thickenForm(draft, thickenMm || 3, 'both'))}
        >
          {t('cadForm.thickenAction')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => apply(pullForm(draft, [[0, 0, bodySize]], 0.5))}
        >
          {t('cadForm.pull')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            addFeature(
              formFromFaceGrid({ width: bodySize, height: bodySize, segments: bodySegments }),
            )
          }
        >
          {t('cadForm.convertFace')}
        </Button>
      </div>
    </div>
  );
}

/**
 * Both slice-33 form surfaces, preserved from the parallel
 * operations-based and body-based implementations that a union merge
 * fused into one file: the operations section (primitive control net,
 * append-operation sculpt session) and the body section (topology
 * operations on the draft body).
 */
export function FormSection({
  design,
  onChange,
}: {
  design: CadDesign;
  onChange: (design: CadDesign) => void;
}) {
  return (
    <>
      <FormOperationsSection design={design} onChange={onChange} />
      <FormBodySection design={design} onChange={onChange} />
    </>
  );
}
