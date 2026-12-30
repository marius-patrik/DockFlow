import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumericInput } from '@/components/numeric-input';
import { Button } from '@/components/ui/button';
import { ALIGN_FACES, COMBINE_OPERATIONS, PULL_AXES, TOOL_SHAPES } from '@/lib/cad/modify';
import { resolveAlign } from '@/lib/cad/resolve-align';
import { resolveCombine } from '@/lib/cad/resolve-combine';
import { resolveDraft } from '@/lib/cad/resolve-draft';
import { resolveMove } from '@/lib/cad/resolve-move';
import type {
  CadAlignFace,
  CadAxis,
  CadCombineOperation,
  CadDesign,
  CadToolShape,
} from '@/lib/cad-types';

/**
 * Draft & modify sidebar section (Fusion parity §4, slice 31):
 * draft with pull axis/parting plane/split-face, boolean combine
 * with keep-tool, point-to-point move, face/centre align. Readouts
 * from the shared engine (cad.modify.* mirrors it server-side).
 */
export function ModifySection({
  design,
  onChange,
}: {
  design: CadDesign;
  onChange: (design: CadDesign) => void;
}) {
  const { t } = useTranslation();
  const [angle, setAngle] = useState(5);
  const [pullAxis, setPullAxis] = useState<CadAxis>('z');
  const [parting, setParting] = useState(10);
  const [split, setSplit] = useState(true);
  const [operation, setOperation] = useState<CadCombineOperation>('cut');
  const [toolShape, setToolShape] = useState<CadToolShape>('cylinder');
  const [toolSize, setToolSize] = useState(8);
  const [keepTool, setKeepTool] = useState(false);
  const [moveTo, setMoveTo] = useState(20);
  const [alignFace, setAlignFace] = useState<CadAlignFace>('min');
  const [alignTarget, setAlignTarget] = useState(0);

  const draft = resolveDraft({ angle, pullAxis, partingOffset: parting, split });
  const combine = resolveCombine({
    operation,
    toolShape,
    toolSize: [toolSize, toolSize, toolSize],
    toolOrigin: [0, 0, 0],
    keepTool,
  });
  const move = resolveMove({ fromPoint: [0, 0, 0], toPoint: [moveTo, 0, 0] });
  const align = resolveAlign({ axis: pullAxis, face: alignFace, target: alignTarget });
  const nextId = (kind: string) =>
    `${kind}-${design.features.filter((f) => f.kind === kind).length + 1}-${Date.now().toString(36)}`;
  const append = (feature: CadDesign['features'][number]) =>
    onChange({ ...design, features: [...design.features, feature] });

  const selectClass = 'h-8 w-full rounded-md border border-input bg-background px-2 text-sm';
  return (
    <div>
      <div className="mb-1 text-xs font-medium text-muted-foreground">{t('cadModify.title')}</div>
      <p className="mb-2 text-xs text-muted-foreground">{t('cadModify.hint')}</p>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs" htmlFor="cad-modify-angle">
          {t('cadModify.angle')}
          <NumericInput id="cad-modify-angle" value={angle} onChange={setAngle} />
        </label>
        <label className="text-xs">
          {t('cadModify.pullAxis')}
          <select
            className={selectClass}
            value={pullAxis}
            onChange={(e) => setPullAxis(e.target.value as CadAxis)}
          >
            {PULL_AXES.map((v) => (
              <option key={v} value={v}>
                {v.toUpperCase()}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs" htmlFor="cad-modify-parting">
          {t('cadModify.parting')}
          <NumericInput id="cad-modify-parting" value={parting} onChange={setParting} />
        </label>
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" checked={split} onChange={(e) => setSplit(e.target.checked)} />
          {t('cadModify.split')}
        </label>
        <label className="text-xs">
          {t('cadModify.operation')}
          <select
            className={selectClass}
            value={operation}
            onChange={(e) => setOperation(e.target.value as CadCombineOperation)}
          >
            {COMBINE_OPERATIONS.map((v) => (
              <option key={v} value={v}>
                {t(`cadModify.op_${v}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs">
          {t('cadModify.toolShape')}
          <select
            className={selectClass}
            value={toolShape}
            onChange={(e) => setToolShape(e.target.value as CadToolShape)}
          >
            {TOOL_SHAPES.map((v) => (
              <option key={v} value={v}>
                {t(`cadModify.shape_${v}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs" htmlFor="cad-modify-tool-size">
          {t('cadModify.toolSize')}
          <NumericInput id="cad-modify-tool-size" value={toolSize} min={0} onChange={setToolSize} />
        </label>
        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={keepTool}
            onChange={(e) => setKeepTool(e.target.checked)}
          />
          {t('cadModify.keepTool')}
        </label>
        <label className="text-xs" htmlFor="cad-modify-move-to">
          {t('cadModify.moveToX')}
          <NumericInput id="cad-modify-move-to" value={moveTo} onChange={setMoveTo} />
        </label>
        <label className="text-xs">
          {t('cadModify.alignFace')}
          <select
            className={selectClass}
            value={alignFace}
            onChange={(e) => setAlignFace(e.target.value as CadAlignFace)}
          >
            {ALIGN_FACES.map((v) => (
              <option key={v} value={v}>
                {t(`cadModify.face_${v}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs" htmlFor="cad-modify-align-target">
          {t('cadModify.alignTarget')}
          <NumericInput
            id="cad-modify-align-target"
            value={alignTarget}
            onChange={setAlignTarget}
          />
        </label>
      </div>
      <div className="mt-2 text-xs text-muted-foreground">
        {t('cadModify.pull')}: {draft.pullDirection.join(', ')} · {t('cadModify.toolVolume')}:{' '}
        {combine.toolVolume.toFixed(1)} mm³ · {t('cadModify.move')}: {move.translation.join(', ')}
        {[...draft.warnings, ...combine.warnings, ...align.warnings].length > 0 && (
          <div>{[...draft.warnings, ...combine.warnings].join('; ')}</div>
        )}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button
          size="sm"
          onClick={() =>
            append({
              id: nextId('draft'),
              kind: 'draft',
              name: `${t('cadModify.draft')} ${angle}°`,
              angle,
              pullAxis,
              partingOffset: parting,
              split,
            })
          }
        >
          {t('cadModify.addDraft')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            append({
              id: nextId('combine'),
              kind: 'combine',
              name: `${t('cadModify.combine')} ${t(`cadModify.op_${operation}`)}`,
              operation,
              toolShape,
              toolSize: [toolSize, toolSize, toolSize],
              toolOrigin: [0, 0, 0],
              keepTool,
            })
          }
        >
          {t('cadModify.addCombine')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            append({
              id: nextId('move'),
              kind: 'move',
              name: t('cadModify.movePoint'),
              translation: [moveTo, 0, 0],
              fromPoint: [0, 0, 0],
              toPoint: [moveTo, 0, 0],
            })
          }
        >
          {t('cadModify.addMove')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            append({
              id: nextId('align'),
              kind: 'align',
              name: `${t('cadModify.align')} ${pullAxis.toUpperCase()} ${alignTarget}`,
              axis: pullAxis,
              face: alignFace,
              target: alignTarget,
            })
          }
        >
          {t('cadModify.addAlign')}
        </Button>
      </div>
    </div>
  );
}
