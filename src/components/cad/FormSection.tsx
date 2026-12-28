import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumericInput } from '@/components/NumericInput';
import { Button } from '@/components/ui/button';
import {
  bridgeForm,
  clearFormSymmetry,
  editForm,
  FORM_DISPLAY_MODES,
  FORM_PRIMITIVES,
  FORM_SELECTION_MODES,
  fillFormHole,
  formBrowser,
  formFromFaceGrid,
  formPrimitive,
  insertFormEdge,
  insertFormPoint,
  pullForm,
  setFormCrease,
  subdivideForm,
  thickenForm,
  validateForm,
  weldFormVertices,
} from '@/lib/cad/form';
import type {
  CadDesign,
  CadFormBody,
  CadFormDisplayMode,
  CadFormPrimitive,
  CadFormSelectionMode,
} from '@/lib/cad-types';

/**
 * Form / T-spline sculpting sidebar section (Fusion parity §6,
 * slice 33): primitives, edit-form triad with soft falloff,
 * topology operations, symmetry, thicken/pull, display modes,
 * finish solid/surface. Engine mirrors cad.form.* procedures.
 */
export function FormSection({
  design,
  onChange,
}: {
  design: CadDesign;
  onChange: (design: CadDesign) => void;
}) {
  const { t } = useTranslation();
  const existing = [...design.features].reverse().find((f) => f.kind === 'form');
  const [primitive, setPrimitive] = useState<CadFormPrimitive>('box');
  const [size, setSize] = useState(40);
  const [segments, setSegments] = useState(2);
  const [draft, setDraft] = useState<CadFormBody>(
    () => existing?.body ?? formPrimitive('box', 40, 2).body,
  );
  const [mode, setMode] = useState<CadFormSelectionMode>('vertex');
  const [selectionId, setSelectionId] = useState(0);
  const [lift, setLift] = useState(10);
  const [rotateDeg, setRotateDeg] = useState(0);
  const [scaleFactor, setScaleFactor] = useState(1);
  const [falloff, setFalloff] = useState(0);
  const [finish, setFinish] = useState<'solid' | 'surface'>('solid');
  const [thickenMm, setThickenMm] = useState(0);
  const [notice, setNotice] = useState('');

  const validation = validateForm(draft);
  const browser = formBrowser(design.features as Array<Record<string, unknown>>);
  const selectClass = 'h-8 w-full rounded-md border border-input bg-background px-2 text-sm';

  const commitDraft = (body: CadFormBody, warnings: string[] = []) => {
    setDraft(body);
    setNotice(warnings.join('; '));
    if (existing) {
      onChange({
        ...design,
        features: design.features.map((feature) =>
          feature.id === existing.id && feature.kind === 'form'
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
            {FORM_PRIMITIVES.map((value) => (
              <option key={value} value={value}>
                {t(`cadForm.primitive_${value}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs" htmlFor="cad-form-size">
          {t('cadForm.size')}
          <NumericInput id="cad-form-size" value={size} min={1} onChange={setSize} />
        </label>
        <label className="text-xs" htmlFor="cad-form-segments">
          {t('cadForm.segments')}
          <NumericInput id="cad-form-segments" value={segments} min={1} onChange={setSegments} />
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
        <label className="text-xs" htmlFor="cad-form-selection">
          {t('cadForm.selectionId')}
          <NumericInput
            id="cad-form-selection"
            value={selectionId}
            min={0}
            onChange={setSelectionId}
          />
        </label>
        <label className="text-xs" htmlFor="cad-form-lift">
          {t('cadForm.lift')}
          <NumericInput id="cad-form-lift" value={lift} onChange={setLift} />
        </label>
        <label className="text-xs" htmlFor="cad-form-falloff">
          {t('cadForm.falloff')}
          <NumericInput id="cad-form-falloff" value={falloff} min={0} onChange={setFalloff} />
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
            onChange={setScaleFactor}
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
        <label className="text-xs" htmlFor="cad-form-thicken">
          {t('cadForm.thicken')}
          <NumericInput id="cad-form-thicken" value={thickenMm} min={0} onChange={setThickenMm} />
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
        <Button size="sm" onClick={() => addFeature(formPrimitive(primitive, size, segments).body)}>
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
                falloffMm: falloff,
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
          onClick={() => apply(pullForm(draft, [[0, 0, size]], 0.5))}
        >
          {t('cadForm.pull')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => addFeature(formFromFaceGrid({ width: size, height: size, segments }))}
        >
          {t('cadForm.convertFace')}
        </Button>
      </div>
    </div>
  );
}
