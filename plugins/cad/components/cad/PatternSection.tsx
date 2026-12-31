import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  CadDesign,
  CadMirrorFace,
  CadPatternComputeType,
  CadPatternTargetType,
} from '../../functions/cad-types';
import {
  COMPUTE_TYPES,
  MIRROR_FACES,
  ORIENTATIONS,
  PATTERN_TYPES,
  resolveMirror,
  resolvePattern,
  SPACING_TYPES,
  TARGET_TYPES,
} from '../../functions/patterns';

/**
 * Patterns & mirror sidebar section (Fusion parity §4, slice 30):
 * mirror about origin/arbitrary/face planes; rectangular (spacing or
 * extent), circular and path patterns with orientation, target and
 * compute types. Instance readout from the shared engine
 * (cad.pattern.* mirrors it server-side).
 */
export function PatternSection({
  design,
  onChange,
}: {
  design: CadDesign;
  onChange: (design: CadDesign) => void;
}) {
  const { t } = useTranslation();
  const [mirrorFace, setMirrorFace] = useState<CadMirrorFace>('right');
  const [targetType, setTargetType] = useState<CadPatternTargetType>('body');
  const [patternType, setPatternType] = useState<'rectangular' | 'circular' | 'path'>(
    'rectangular',
  );
  const [spacingType, setSpacingType] = useState<'spacing' | 'extent'>('extent');
  const [countX, setCountX] = useState(3);
  const [countY, setCountY] = useState(2);
  const [spanX, setSpanX] = useState(40);
  const [spanY, setSpanY] = useState(30);
  const [pathCount, setPathCount] = useState(4);
  const [orientation, setOrientation] = useState<'tangent' | 'fixed'>('tangent');
  const [computeType, setComputeType] = useState<CadPatternComputeType>('optimised');

  const mirror = resolveMirror({ face: mirrorFace, targetType });
  const pattern = resolvePattern({
    patternType,
    spacingType,
    counts: [countX, countY, 1],
    spacing: [spanX, spanY, 10],
    extent: [spanX, spanY, 10],
    count: patternType === 'circular' ? countX : pathCount,
    totalAngle: 360,
    path: [
      [0, 0, 0],
      [spanX, 0, 0],
      [spanX, spanY, 0],
    ],
    pathSpacing: spanX / Math.max(1, pathCount - 1),
    pathExtent: spanX + spanY,
    orientation,
    targetType,
    computeType,
  });
  const nextId = (kind: string) =>
    `${kind}-${design.features.filter((f) => f.kind === kind).length + 1}-${Date.now().toString(36)}`;

  const addMirror = () =>
    onChange({
      ...design,
      features: [
        ...design.features,
        {
          id: nextId('mirror'),
          kind: 'mirror',
          name: `${t('cadPattern.mirror')} ${t(`cadPattern.face_${mirrorFace}`)}`,
          plane: 'YZ',
          offset: 0,
          operation: 'join',
          face: mirrorFace,
          targetType,
        },
      ],
    });
  const addPattern = () =>
    onChange({
      ...design,
      features: [
        ...design.features,
        {
          id: nextId('pattern'),
          kind: 'pattern',
          name: `${t('cadPattern.pattern')} ${t(`cadPattern.type_${patternType}`)} ×${pattern.placedCount}`,
          patternType,
          spacingType,
          counts: [countX, countY, 1],
          spacing: [spanX, spanY, 10],
          extent: [spanX, spanY, 10],
          count: patternType === 'circular' ? countX : pathCount,
          totalAngle: 360,
          path: [
            [0, 0, 0],
            [spanX, 0, 0],
            [spanX, spanY, 0],
          ],
          pathSpacing: spanX / Math.max(1, pathCount - 1),
          pathExtent: spanX + spanY,
          orientation,
          targetType,
          computeType,
        },
      ],
    });

  const selectClass = 'h-8 w-full rounded-md border border-input bg-background px-2 text-sm';
  return (
    <div>
      <div className="mb-1 text-xs font-medium text-muted-foreground">{t('cadPattern.title')}</div>
      <p className="mb-2 text-xs text-muted-foreground">{t('cadPattern.hint')}</p>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs">
          {t('cadPattern.mirrorFace')}
          <ChoiceSelect
            className={selectClass}
            value={mirrorFace}
            onValueChange={(e) => setMirrorFace(e as CadMirrorFace)}
          >
            {MIRROR_FACES.map((v) => (
              <option key={v} value={v}>
                {t(`cadPattern.face_${v}`)}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <label className="text-xs">
          {t('cadPattern.targetType')}
          <ChoiceSelect
            className={selectClass}
            value={targetType}
            onValueChange={(e) => setTargetType(e as CadPatternTargetType)}
          >
            {TARGET_TYPES.map((v) => (
              <option key={v} value={v}>
                {t(`cadPattern.target_${v}`)}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <label className="text-xs">
          {t('cadPattern.patternType')}
          <ChoiceSelect
            className={selectClass}
            value={patternType}
            onValueChange={(e) => setPatternType(e as typeof patternType)}
          >
            {PATTERN_TYPES.map((v) => (
              <option key={v} value={v}>
                {t(`cadPattern.type_${v}`)}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <label className="text-xs">
          {t('cadPattern.spacingType')}
          <ChoiceSelect
            className={selectClass}
            value={spacingType}
            onValueChange={(e) => setSpacingType(e as typeof spacingType)}
          >
            {SPACING_TYPES.map((v) => (
              <option key={v} value={v}>
                {t(`cadPattern.spacing_${v}`)}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <label className="text-xs" htmlFor="cad-pattern-count-x">
          {t('cadPattern.countX')}
          <NumericInput id="cad-pattern-count-x" value={countX} min={1} onChange={setCountX} />
        </label>
        <label className="text-xs" htmlFor="cad-pattern-count-y">
          {t('cadPattern.countY')}
          <NumericInput id="cad-pattern-count-y" value={countY} min={1} onChange={setCountY} />
        </label>
        <label className="text-xs" htmlFor="cad-pattern-span-x">
          {t('cadPattern.spanX')}
          <NumericInput id="cad-pattern-span-x" value={spanX} min={0} onChange={setSpanX} />
        </label>
        <label className="text-xs" htmlFor="cad-pattern-span-y">
          {t('cadPattern.spanY')}
          <NumericInput id="cad-pattern-span-y" value={spanY} min={0} onChange={setSpanY} />
        </label>
        <label className="text-xs" htmlFor="cad-pattern-path-count">
          {t('cadPattern.pathCount')}
          <NumericInput
            id="cad-pattern-path-count"
            value={pathCount}
            min={1}
            onChange={setPathCount}
          />
        </label>
        <label className="text-xs">
          {t('cadPattern.orientation')}
          <ChoiceSelect
            className={selectClass}
            value={orientation}
            onValueChange={(e) => setOrientation(e as typeof orientation)}
          >
            {ORIENTATIONS.map((v) => (
              <option key={v} value={v}>
                {t(`cadPattern.orientation_${v}`)}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <label className="text-xs">
          {t('cadPattern.computeType')}
          <ChoiceSelect
            className={selectClass}
            value={computeType}
            onValueChange={(e) => setComputeType(e as CadPatternComputeType)}
          >
            {COMPUTE_TYPES.map((v) => (
              <option key={v} value={v}>
                {t(`cadPattern.compute_${v}`)}
              </option>
            ))}
          </ChoiceSelect>
        </label>
      </div>
      <div className="mt-2 text-xs text-muted-foreground">
        {t('cadPattern.instances')}: {pattern.placedCount} · {t('cadPattern.mirror')}:{' '}
        {mirror.source}
        {pattern.warnings.length > 0 && <div>{pattern.warnings.join('; ')}</div>}
      </div>
      <div className="mt-2 flex gap-2">
        <Button size="sm" onClick={addPattern}>
          {t('cadPattern.addPattern')}
        </Button>
        <Button size="sm" variant="outline" onClick={addMirror}>
          {t('cadPattern.addMirror')}
        </Button>
      </div>
    </div>
  );
}
