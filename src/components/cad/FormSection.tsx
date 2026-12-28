import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumericInput } from '@/components/NumericInput';
import { Button } from '@/components/ui/button';
import {
  FORM_CONVERT_TARGETS,
  FORM_DISPLAY_MODES,
  FORM_PRIMITIVES,
  FORM_SELECTION_MODES,
  FORM_SYMMETRY_PLANES,
  resolveForm,
} from '@/lib/cad/form';
import type {
  CadDesign,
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
 * sculpt session in the timeline.
 */
export function FormSection({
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
    </div>
  );
}
