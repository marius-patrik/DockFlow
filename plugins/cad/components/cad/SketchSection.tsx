import { RequiredMark } from '@dockflow/lib/components/FormErrorSummary';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  CadConstraint,
  CadDesign,
  CadSketchEntity,
  CadSketchEntityRole,
} from '../../functions/cad-types';
import {
  autoDimension,
  constraintGlyphs,
  dimensionFromExpression,
  inferConstraints,
  measureDimensions,
  toggleRadiusDiameter,
} from '../../functions/sketch-dimensions';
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
} from '../../functions/sketch-geometry';
import {
  explodeSketchText,
  importCurvesIntoSketch,
  projectToSketch,
  resolveSketchFrame,
  setEntityRole,
  sketchLifecycle,
} from '../../functions/sketch-planes';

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
  const [activeId, setActiveId] = useState<string | null>(null);
  const [hostOffset, setHostOffset] = useState(10);
  const [textValue, setTextValue] = useState('TEXT');
  const [textError, setTextError] = useState('');
  const [textHeight, setTextHeight] = useState(6);
  const [dimPrecision, setDimPrecision] = useState(2);
  const [dimExpression, setDimExpression] = useState('');
  const [dimError, setDimError] = useState('');
  const [showAllDimensions, setShowAllDimensions] = useState(false);
  const sketches = design.features.filter((f) => f.kind === 'sketch');
  const sketch = sketches.find((f) => f.id === activeId) ?? sketches[0];
  const entities: CadSketchEntity[] = sketch?.kind === 'sketch' ? sketch.entities : [];
  // Health/dimensions/glyphs derive from the whole sketch; memoize so
  // unrelated panel state (sides, width, expression text) does not
  // re-run them over hundreds of entities/constraints per keystroke.
  const health = useMemo(() => sketchHealth(entities), [entities]);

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
  const constraints: CadConstraint[] = sketch?.kind === 'sketch' ? (sketch.constraints ?? []) : [];
  const showDimensions = sketch?.kind === 'sketch' ? sketch.showDimensions !== false : true;
  const dimensions = useMemo(
    () => measureDimensions(entities, constraints, { precision: dimPrecision }),
    [entities, constraints, dimPrecision],
  );
  const glyphs = useMemo(() => constraintGlyphs(entities, constraints), [entities, constraints]);
  const setSketchFields = (fields: { constraints?: CadConstraint[]; showDimensions?: boolean }) => {
    if (!sketch) return;
    onChange({
      ...design,
      features: design.features.map((f) =>
        f.id === sketch.id && f.kind === 'sketch' ? { ...f, ...fields } : f,
      ),
    });
  };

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
        {sketches.map((entry) => (
          <Button
            key={entry.id}
            type="button"
            size="sm"
            variant={sketch?.id === entry.id ? 'default' : 'outline'}
            onClick={() => setActiveId(entry.id)}
          >
            {entry.name}
            {entry.visible === false ? ` (${t('cadSketch.hidden')})` : ''}
          </Button>
        ))}
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => {
            const id = `sketch-${Date.now()}`;
            onChange(
              sketchLifecycle(design, {
                op: 'create',
                id,
                name: `Sketch${sketches.length + 1}`,
                host: { kind: 'origin', plane: 'XY' },
              }),
            );
            setActiveId(id);
          }}
        >
          {t('cadSketch.newSketch')}
        </Button>
      </div>
      <div className="mb-1 text-xs font-medium text-muted-foreground">
        {t('cadSketch.host')}
        {sketch?.kind === 'sketch'
          ? `: ${sketch.host?.kind ?? (sketch.planeId ? 'construction' : sketch.plane)}`
          : ''}
      </div>
      <div className="mb-2 flex flex-wrap items-center gap-1">
        {(['XY', 'XZ', 'YZ'] as const).map((plane) => (
          <Button
            key={plane}
            type="button"
            size="sm"
            variant="outline"
            disabled={!sketch}
            onClick={() =>
              sketch &&
              onChange(
                sketchLifecycle(design, {
                  op: 'redefine-host',
                  sketchId: sketch.id,
                  host: { kind: 'origin', plane },
                }),
              )
            }
          >
            {plane}
          </Button>
        ))}
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!sketch || !design.features.some((f) => f.kind === 'constructionPlane')}
          onClick={() => {
            const plane = design.features.find((f) => f.kind === 'constructionPlane');
            if (sketch && plane)
              onChange(
                sketchLifecycle(design, {
                  op: 'redefine-host',
                  sketchId: sketch.id,
                  host: { kind: 'construction', planeId: plane.id },
                }),
              );
          }}
        >
          {t('cadSketch.hostConstruction')}
        </Button>
        {(['top', 'bottom'] as const).map((face) => (
          <Button
            key={face}
            type="button"
            size="sm"
            variant="outline"
            disabled={!sketch}
            onClick={() =>
              sketch &&
              onChange(
                sketchLifecycle(design, {
                  op: 'redefine-host',
                  sketchId: sketch.id,
                  host: { kind: 'planar-face', face, offset: hostOffset },
                }),
              )
            }
          >
            {t(face === 'top' ? 'cadSketch.hostTopFace' : 'cadSketch.hostBottomFace')}
          </Button>
        ))}
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!sketch}
          onClick={() =>
            sketch &&
            onChange(
              sketchLifecycle(design, {
                op: 'redefine-host',
                sketchId: sketch.id,
                host: {
                  kind: 'tangent-cylinder',
                  centre: [0, 0],
                  radius: Math.max(1, hostOffset),
                  angleDeg: 0,
                },
              }),
            )
          }
        >
          {t('cadSketch.hostTangent')}
        </Button>
        <label className="text-xs text-muted-foreground" htmlFor="cad-sketch-host-offset">
          {t('cadSketch.hostOffset')}
        </label>
        <NumericInput
          id="cad-sketch-host-offset"
          value={hostOffset}
          onChange={(v) => setHostOffset(v)}
        />
      </div>
      <div className="mb-2 flex flex-wrap gap-1">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={!sketch}
          onClick={() =>
            sketch?.kind === 'sketch' &&
            onChange(
              sketchLifecycle(design, {
                op: 'orientation',
                sketchId: sketch.id,
                flipNormal: !(sketch.orientation?.flipNormal ?? false),
                swapAxes: sketch.orientation?.swapAxes ?? false,
              }),
            )
          }
        >
          {t('cadSketch.flipNormal')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={!sketch}
          onClick={() =>
            sketch?.kind === 'sketch' &&
            onChange(
              sketchLifecycle(design, {
                op: 'orientation',
                sketchId: sketch.id,
                flipNormal: sketch.orientation?.flipNormal ?? false,
                swapAxes: !(sketch.orientation?.swapAxes ?? false),
              }),
            )
          }
        >
          {t('cadSketch.swapAxes')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={!sketch}
          onClick={() =>
            sketch?.kind === 'sketch' &&
            onChange(
              sketchLifecycle(design, {
                op: 'visibility',
                sketchId: sketch.id,
                visible: sketch.visible === false,
              }),
            )
          }
        >
          {t('cadSketch.toggleVisibility')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => onChange(sketchLifecycle(design, { op: 'auto-hide-consumed' }))}
        >
          {t('cadSketch.autoHide')}
        </Button>
      </div>
      <div className="mb-2 flex flex-wrap gap-1">
        {(['construction', 'centreline', 'reference', 'normal'] as CadSketchEntityRole[]).map(
          (role) => (
            <Button
              key={role}
              type="button"
              size="sm"
              variant="ghost"
              disabled={!sketch || entities.length === 0}
              onClick={() => setEntities(setEntityRole(entities, role))}
            >
              {t(`cadSketch.role.${role}`)}
            </Button>
          ),
        )}
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={!sketch}
          onClick={() =>
            sketch?.kind === 'sketch' &&
            onChange({
              ...design,
              features: design.features.map((f) =>
                f.id === sketch.id && f.kind === 'sketch'
                  ? {
                      ...f,
                      points: [
                        ...(f.points ?? []),
                        {
                          id: `point-${Date.now()}`,
                          x: 0,
                          y: 0,
                          role: 'construction' as const,
                        },
                      ],
                    }
                  : f,
              ),
            })
          }
        >
          {t('cadSketch.addPoint')}
          {sketch?.kind === 'sketch' && sketch.points?.length ? ` (${sketch.points.length})` : ''}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={!sketch}
          onClick={() => {
            if (sketch?.kind !== 'sketch') return;
            const reference3d = [
              {
                id: `axes-${Date.now()}`,
                kind: 'polyline' as const,
                points: [
                  [-30, 0, 0],
                  [30, 0, 0],
                ] as Array<[number, number, number]>,
              },
              {
                id: `axes-y-${Date.now()}`,
                kind: 'polyline' as const,
                points: [
                  [0, -30, 0],
                  [0, 30, 0],
                ] as Array<[number, number, number]>,
              },
            ];
            const projected = projectToSketch(resolveSketchFrame(sketch), reference3d);
            onChange({
              ...design,
              features: design.features.map((f) =>
                f.id === sketch.id && f.kind === 'sketch'
                  ? {
                      ...f,
                      entities: [...f.entities, ...projected.entities],
                      reference3d: [...(f.reference3d ?? []), ...reference3d],
                    }
                  : f,
              ),
            });
          }}
        >
          {t('cadSketch.projectAxes')}
        </Button>
      </div>
      <div className="mb-2 flex flex-wrap items-center gap-1">
        <label htmlFor="cad-sketch-text" className="text-xs text-muted-foreground">
          {t('cadSketch.text')}
          <RequiredMark />
        </label>
        <Input
          id="cad-sketch-text"
          aria-required
          aria-invalid={textError ? true : undefined}
          className="h-8 min-w-0 flex-1 rounded-md border bg-transparent px-2 text-xs"
          value={textValue}
          maxLength={200}
          onChange={(event) => {
            setTextValue(event.target.value);
            setTextError('');
          }}
        />
        {textError ? (
          <span role="alert" className="w-full text-xs text-destructive">
            {textError}
          </span>
        ) : null}
        <NumericInput
          id="cad-sketch-text-height"
          value={textHeight}
          min={0.1}
          onChange={(v) => setTextHeight(v)}
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!sketch}
          onClick={() => {
            if (!textValue.trim()) {
              setTextError(t('sketchTextRequired'));
              document.getElementById('cad-sketch-text')?.focus();
              return;
            }
            append(
              explodeSketchText({
                id: `text-${Date.now()}`,
                text: textValue,
                x: -20,
                y: -25,
                height: textHeight,
                font: 'stroke',
                align: 'left',
              }),
            );
          }}
        >
          {t('cadSketch.explodeText')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!sketch || entities.length === 0}
          onClick={() => {
            if (!textValue.trim()) {
              setTextError(t('sketchTextRequired'));
              document.getElementById('cad-sketch-text')?.focus();
              return;
            }
            append(
              explodeSketchText(
                {
                  id: `text-path-${Date.now()}`,
                  text: textValue,
                  x: 0,
                  y: 0,
                  height: textHeight,
                  font: 'stroke',
                  align: 'centre',
                },
                entities[0],
              ),
            );
          }}
        >
          {t('cadSketch.textOnPath')}
        </Button>
        <label className="text-xs text-muted-foreground">
          {t('cadSketch.importCurves')}
          <input
            type="file"
            accept=".dxf,.svg"
            className="ms-1 max-w-36 text-xs"
            disabled={!sketch}
            onChange={async (event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              const format = file.name.toLowerCase().endsWith('.svg') ? 'svg' : 'dxf';
              append(importCurvesIntoSketch(format, await file.text()).entities);
              event.target.value = '';
            }}
          />
        </label>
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
      <div className="mb-2">
        <div className="mb-1 flex flex-wrap items-center gap-1">
          <span className="text-xs font-medium">{t('cadSketch.dim.title')}</span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={!sketch}
            onClick={() => setSketchFields({ showDimensions: !showDimensions })}
          >
            {showDimensions ? t('cadSketch.dim.hide') : t('cadSketch.dim.show')}
          </Button>
          <NumericInput
            id="cad-sketch-dim-precision"
            value={dimPrecision}
            min={0}
            max={6}
            onChange={(v) => setDimPrecision(Math.round(v))}
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!sketch || entities.length === 0}
            onClick={() =>
              setSketchFields({
                // Server schema caps sketch constraints at 10000;
                // appending past it makes every save fail validation.
                constraints: [
                  ...constraints,
                  ...autoDimension(entities, constraints).slice(
                    0,
                    Math.max(0, 10_000 - constraints.length),
                  ),
                ],
              })
            }
          >
            {t('cadSketch.dim.auto')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!sketch || entities.length === 0}
            onClick={() =>
              setSketchFields({
                constraints: [
                  ...constraints,
                  ...inferConstraints(entities, { existing: constraints })
                    .slice(0, Math.max(0, 10_000 - constraints.length))
                    .map((i) => i.constraint),
                ],
              })
            }
          >
            {t('cadSketch.dim.infer')}
          </Button>
        </div>
        {showDimensions && dimensions.length > 0 && (
          <ul className="mb-1 space-y-0.5 text-xs">
            {(showAllDimensions ? dimensions : dimensions.slice(0, 200)).map((dim) => (
              <li key={dim.id} className="flex items-center gap-1">
                <span className="min-w-24">
                  {dim.kind} {dim.formatted}
                  {dim.satisfied ? '' : ` ≠ ${dim.measured.toFixed(dimPrecision)}`}
                </span>
                {(dim.kind === 'radius' || dim.kind === 'diameter') && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      setSketchFields({
                        constraints: constraints.map((c) =>
                          c.id === dim.id ? toggleRadiusDiameter(c) : c,
                        ),
                      })
                    }
                  >
                    {dim.kind === 'radius' ? '⌀' : 'R'}
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={!dimExpression}
                  onClick={() => {
                    try {
                      const parameters = Object.fromEntries(
                        (design.parameters ?? []).map((param) => [param.name, param.value]),
                      );
                      const { value } = dimensionFromExpression(dimExpression, parameters);
                      setDimError('');
                      setSketchFields({
                        constraints: constraints.map((c) =>
                          c.id === dim.id && 'value' in c ? { ...c, value } : c,
                        ),
                      });
                    } catch (error) {
                      setDimError(error instanceof Error ? error.message : String(error));
                    }
                  }}
                >
                  {t('cadSketch.dim.applyExpression')}
                </Button>
              </li>
            ))}
          </ul>
        )}
        {showDimensions && dimensions.length > 200 && (
          <div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">
            <span>
              {t('cadSketch.dim.showing', {
                shown: showAllDimensions ? dimensions.length : 200,
                total: dimensions.length,
              })}
            </span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              aria-expanded={showAllDimensions}
              onClick={() => setShowAllDimensions(!showAllDimensions)}
            >
              {showAllDimensions ? t('cadSketch.dim.showFewer') : t('cadSketch.dim.showAll')}
            </Button>
          </div>
        )}
        <Input
          aria-label={t('cadSketch.dim.expression')}
          className="h-8 w-full rounded-md border bg-transparent px-2 text-xs"
          value={dimExpression}
          maxLength={500}
          placeholder={t('cadSketch.dim.expressionHint')}
          onChange={(event) => setDimExpression(event.target.value)}
        />
        {dimError && <p className="text-xs text-destructive">{dimError}</p>}
        {glyphs.length > 0 && (
          <p className="text-xs text-muted-foreground">
            {t('cadSketch.dim.glyphs')}: {glyphs.map((g) => g.glyph).join(' ')}
          </p>
        )}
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
