import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumericInput } from '@/components/NumericInput';
import { Button } from '@/components/ui/button';
import {
  buildCircle,
  buildEllipse,
  buildPolygon,
  buildRectangle,
  buildSlot,
  buildSpline,
  circularPattern,
  mirrorEntities,
  offsetEntities,
  rectangularPattern,
  scaleEntities,
  sketchHealth,
} from '@/lib/cad/sketch-geometry';
import type { CadDesign, CadSketchEntity } from '@/lib/cad-types';

/**
 * Sketch sidebar section (Fusion parity §3): geometry builders
 * append to the active sketch, transforms act on its entities,
 * health readout shows profiles/open ends/duplicates/intersections.
 * All geometry comes from the shared pure engine (cad.sketch.*).
 */
export function SketchSection({
  design,
  onChange,
}: {
  design: CadDesign;
  onChange: (design: CadDesign) => void;
}) {
  const { t } = useTranslation();
  const [sides, setSides] = useState(6);
  const [width, setWidth] = useState(10);
  const sketch = design.features.find((f) => f.kind === 'sketch');
  const entities: CadSketchEntity[] = sketch?.kind === 'sketch' ? sketch.entities : [];
  const health = sketchHealth(entities);

  const setEntities = (next: CadSketchEntity[]) => {
    if (!sketch) return;
    onChange({
      ...design,
      features: design.features.map((f) =>
        f.id === sketch.id && f.kind === 'sketch' ? { ...f, entities: next } : f,
      ),
    });
  };
  const append = (built: CadSketchEntity[]) => setEntities([...entities, ...built]);

  const builders: Array<{ key: string; build: () => CadSketchEntity[] }> = [
    { key: 'rectangleCorner', build: () => buildRectangle('corner', [-20, -10], [20, 10]) },
    { key: 'rectangleCentre', build: () => buildRectangle('centre', [0, 0], [20, 10]) },
    {
      key: 'rectangleThreePoint',
      build: () => buildRectangle('three-point', [-20, -10], [20, -10], [20, 10]),
    },
    { key: 'circleDiameter', build: () => buildCircle('centre-diameter', [0, 0], [30, 0]) },
    { key: 'circleTwoPoint', build: () => buildCircle('two-point', [-15, 0], [15, 0]) },
    {
      key: 'circleThreePoint',
      build: () => buildCircle('three-point', [15, 0], [0, 15], [-15, 0]),
    },
    { key: 'ellipse', build: () => buildEllipse([0, 0], 20, 10) },
    { key: 'polygonInscribed', build: () => buildPolygon('inscribed', sides, [0, 0], [20, 0]) },
    {
      key: 'polygonCircumscribed',
      build: () => buildPolygon('circumscribed', sides, [0, 0], [20, 0]),
    },
    { key: 'polygonEdge', build: () => buildPolygon('edge', sides, [-10, -10], [10, -10]) },
    { key: 'slotOverall', build: () => buildSlot('overall', [-20, 0], [20, 0], width) },
    {
      key: 'slotCentreToCentre',
      build: () => buildSlot('centre-to-centre', [-15, 0], [15, 0], width),
    },
    {
      key: 'splineFit',
      build: () =>
        buildSpline('fit', [
          [-20, 0],
          [-10, 12],
          [10, -12],
          [20, 0],
        ]),
    },
    {
      key: 'splineControl',
      build: () =>
        buildSpline('control', [
          [-20, 0],
          [-10, 16],
          [10, 16],
          [20, 0],
        ]),
    },
  ];
  const transforms: Array<{ key: string; run: () => CadSketchEntity[] }> = [
    { key: 'mirror', run: () => [...entities, ...mirrorEntities(entities, [0, 0], [0, 1])] },
    { key: 'circularPattern', run: () => circularPattern(entities, [0, 0], 4) },
    { key: 'rectangularPattern', run: () => rectangularPattern(entities, 2, 2, [45, 30]) },
    { key: 'offset', run: () => [...entities, ...offsetEntities(entities, 2)] },
    { key: 'scale', run: () => scaleEntities(entities, [0, 0], 1.25) },
  ];

  return (
    <div>
      <div className="mb-1 text-xs font-medium text-muted-foreground">{t('cadSketch.title')}</div>
      <p className="mb-2 text-xs text-muted-foreground">{t('cadSketch.hint')}</p>
      <div className="mb-2 flex items-center gap-2">
        <label className="text-xs text-muted-foreground" htmlFor="cad-sketch-sides">
          {t('cadSketch.sides')}
        </label>
        <NumericInput
          id="cad-sketch-sides"
          value={sides}
          min={3}
          max={64}
          onChange={(v) => setSides(Math.max(3, Math.round(v)))}
        />
        <label className="text-xs text-muted-foreground" htmlFor="cad-sketch-width">
          {t('cadSketch.slotWidth')}
        </label>
        <NumericInput id="cad-sketch-width" value={width} min={0.1} onChange={(v) => setWidth(v)} />
      </div>
      <div className="mb-2 flex flex-wrap gap-1">
        {builders.map((builder) => (
          <Button
            key={builder.key}
            type="button"
            size="sm"
            variant="outline"
            disabled={!sketch}
            onClick={() => append(builder.build())}
          >
            {t(`cadSketch.builder.${builder.key}`)}
          </Button>
        ))}
      </div>
      <div className="mb-2 flex flex-wrap gap-1">
        {transforms.map((transform) => (
          <Button
            key={transform.key}
            type="button"
            size="sm"
            variant="ghost"
            disabled={!sketch || entities.length === 0}
            onClick={() => setEntities(transform.run())}
          >
            {t(`cadSketch.transform.${transform.key}`)}
          </Button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        {t('cadSketch.health', {
          entities: entities.length,
          profiles: health.profiles.filter((p) => p.closed).length,
          openEnds: health.openEnds.length,
          duplicates: health.duplicatePairs.length,
          intersections: health.selfIntersections.length,
          length: health.totalLength.toFixed(1),
        })}
      </p>
    </div>
  );
}
