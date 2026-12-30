import { registerCommand } from '@dockflow/lib/keybindings';
import { getShellHost } from '@dockflow/lib/shell-host/get-shell-host';
import { useToolbarContributions } from '@dockflow/lib/toolbar';
import { Box, Circle, Download, Plus, Square, Upload } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { CAD_COMMANDS } from '@/lib/cad/customisation';
import { formatCadLength } from '@/lib/cad/customisation-format-cad-length';
import { normalizeCustomisation } from '@/lib/cad/normalize-customisation';
import type { CadPointRef } from '@/lib/cad-types/part-01';
import { registerCommand } from '@/lib/register-command';
import { useToolbarContributions } from '@/lib/use-toolbar-contributions';
import { useAppStore } from '@/store/app-store';
import type { CadPointRef } from '../functions/cad-types/part-01';
import { CAD_COMMANDS, formatCadLength, normalizeCustomisation } from '../functions/customisation';
import { cadSolidToolbarAction } from './CadSolidToolbar';
import { type CadToolbarContext, nextConstraintId, nextFeatureId } from './CadToolbarContext';

/** CAD keybinding commands + global-toolbar contributions, split out
 * of CadPanel; behaviour identical, state arrives via context. */
export function useCadToolbar(ctx: CadToolbarContext) {
  const {
    design,
    sketch,
    extrude,
    sketchConstraints,
    selectedEntities,
    draftPoints,
    result,
    cadPrefs,
    fileRef,
    addRectangle,
    addCircle,
    closeDraft,
    addConstraint,
    addSolidFeature,
    setSketchEntities,
    applyDesign,
    setError,
    newDesign,
    downloadStep,
    entityPoint,
  } = ctx;
  // Fusion-default keybindings (§17): catalogue commands registered in
  // the shell registry (rebindable, conflict-checked), gated to the
  // active CAD panel so single letters never steal other panels.
  const cadCommandHandlers = {
    'cad.sketch.line': () =>
      sketch?.kind === 'sketch' &&
      setSketchEntities(
        [...sketch.entities, { type: 'line', x1: -20, y1: 0, x2: 20, y2: 0 }],
        sketchConstraints,
      ),
    'cad.sketch.circle': addCircle,
    'cad.sketch.rectangle': addRectangle,
    'cad.sketch.arc': () =>
      sketch?.kind === 'sketch' &&
      setSketchEntities(
        [...sketch.entities, { type: 'arc', x1: -20, y1: 0, xm: 0, ym: 15, x2: 20, y2: 0 }],
        sketchConstraints,
      ),
    'cad.sketch.dimension': () => {
      const entity = sketch?.kind === 'sketch' ? sketch.entities[selectedEntities[0] ?? 0] : null;
      if (!entity) return;
      addConstraint({
        id: nextConstraintId(),
        kind: entity.type === 'circle' ? 'diameter' : 'length',
        entity: selectedEntities[0] ?? 0,
        value: entity.type === 'circle' ? entity.r * 2 : 40,
      });
    },
    'cad.sketch.close': closeDraft,
    'cad.solid.extrude': () =>
      sketch &&
      !extrude &&
      addSolidFeature({
        id: nextFeatureId('extrude'),
        kind: 'extrude',
        name: 'Extrude',
        sketchId: sketch.id,
        depth: 10,
        operation: 'join',
      }),
    'cad.solid.pressPull': () => {
      if (extrude?.kind !== 'extrude') return;
      applyDesign({
        ...design,
        features: design.features.map((f) =>
          f.id === extrude.id && f.kind === 'extrude' ? { ...f, depth: f.depth + 1 } : f,
        ),
      });
    },
    'cad.solid.revolve': () =>
      sketch &&
      addSolidFeature({
        id: nextFeatureId('revolve'),
        kind: 'revolve',
        name: 'Revolve',
        sketchId: sketch.id,
        axis: 'y',
        angle: 360,
        operation: 'join',
      }),
    'cad.solid.fillet': () =>
      addSolidFeature({
        id: nextFeatureId('fillet'),
        kind: 'fillet',
        name: 'Fillet',
        radius: 2,
        edges: 'vertical',
      }),
    'cad.solid.chamfer': () =>
      addSolidFeature({
        id: nextFeatureId('chamfer'),
        kind: 'chamfer',
        name: 'Chamfer',
        distance: 2,
        edges: 'vertical',
      }),
    'cad.solid.hole': () =>
      addSolidFeature({
        id: nextFeatureId('hole'),
        kind: 'hole',
        name: 'Hole',
        position: [0, 0],
        diameter: 6,
        depth: 10,
        holeType: 'simple',
      }),
    'cad.solid.box': () =>
      addSolidFeature({
        id: nextFeatureId('box'),
        kind: 'primitive',
        name: 'Box',
        shape: 'box',
        size: [20, 20, 10],
        origin: [0, 0, 5],
        operation: 'join',
      }),
    'cad.solid.cylinder': () =>
      addSolidFeature({
        id: nextFeatureId('cylinder'),
        kind: 'primitive',
        name: 'Cylinder',
        shape: 'cylinder',
        size: [10, 10, 0],
        origin: [0, 0, 5],
        operation: 'join',
      }),
    'cad.inspect.measure': () =>
      setError(
        result
          ? `Measure: volume ${result.mass.volume.toFixed(1)} mm³ · size ${result.mass.bbox.max
              .map((value, i) =>
                formatCadLength(cadPrefs, value - (result.mass.bbox.min[i] ?? value)),
              )
              .join(' × ')}`
          : 'Measure: recompute first',
      ),
    'cad.design.new': () => void newDesign(),
    'cad.design.save': () => applyDesign(design),
    'cad.shortcutBar': () =>
      setError(
        `Shortcut bar: ${normalizeCustomisation(design.customisation).shortcutBar.join(', ')}`,
      ),
  } as Record<string, () => void>;
  const cadCommandHandlersRef = useRef(cadCommandHandlers);
  cadCommandHandlersRef.current = cadCommandHandlers;
  useEffect(() => {
    const disposers = CAD_COMMANDS.map((command) =>
      registerCommand({
        id: command.id,
        label: command.label,
        category: `CAD · ${command.workspace}`,
        defaultBinding: command.defaultBinding,
        when: () => getShellHost().activePanelId() === 'cad',
        handler: () => cadCommandHandlersRef.current[command.id]?.(),
      }),
    );
    return () => {
      for (const dispose of disposers) dispose();
    };
  }, []);

  useToolbarContributions('cad', {
    actions: [
      { id: 'cad.new', label: 'New design', icon: Plus, onSelect: () => void newDesign() },
      {
        id: 'cad.sketch',
        label: 'Sketch',
        icon: Square,
        submenu: [
          { id: 'cad.sketch.rectangle', label: 'Rectangle', icon: Square, onSelect: addRectangle },
          { id: 'cad.sketch.circle', label: 'Circle', icon: Circle, onSelect: addCircle },
          {
            id: 'cad.sketch.close',
            label: 'Close profile',
            icon: Box,
            disabled: draftPoints.length < 3,
            onSelect: closeDraft,
          },
        ],
      },
      {
        id: 'cad.constrain',
        label: 'Constrain',
        icon: Square,
        disabled: selectedEntities.length === 0,
        submenu: [
          {
            id: 'cad.constrain.horizontal',
            label: 'Horizontal',
            disabled: selectedEntities.length !== 1,
            onSelect: () =>
              addConstraint({
                id: nextConstraintId(),
                kind: 'horizontal',
                entity: selectedEntities[0] ?? 0,
              }),
          },
          {
            id: 'cad.constrain.vertical',
            label: 'Vertical',
            disabled: selectedEntities.length !== 1,
            onSelect: () =>
              addConstraint({
                id: nextConstraintId(),
                kind: 'vertical',
                entity: selectedEntities[0] ?? 0,
              }),
          },
          {
            id: 'cad.constrain.length',
            label: 'Length dimension',
            disabled: selectedEntities.length !== 1,
            onSelect: () => {
              const entity =
                sketch?.kind === 'sketch' ? sketch.entities[selectedEntities[0] ?? 0] : null;
              if (!entity) return;
              const [x1, y1] = entityPoint(entity, 'start');
              const [x2, y2] = entityPoint(entity, 'end');
              addConstraint({
                id: nextConstraintId(),
                kind: entity.type === 'circle' ? 'diameter' : 'length',
                entity: selectedEntities[0] ?? 0,
                value: entity.type === 'circle' ? entity.r * 2 : Math.hypot(x2 - x1, y2 - y1),
              });
            },
          },
          {
            id: 'cad.constrain.parallel',
            label: 'Parallel',
            disabled: selectedEntities.length !== 2,
            onSelect: () =>
              addConstraint({
                id: nextConstraintId(),
                kind: 'parallel',
                a: selectedEntities[0] ?? 0,
                b: selectedEntities[1] ?? 0,
              }),
          },
          {
            id: 'cad.constrain.perpendicular',
            label: 'Perpendicular',
            disabled: selectedEntities.length !== 2,
            onSelect: () =>
              addConstraint({
                id: nextConstraintId(),
                kind: 'perpendicular',
                a: selectedEntities[0] ?? 0,
                b: selectedEntities[1] ?? 0,
              }),
          },
          {
            id: 'cad.constrain.equal',
            label: 'Equal',
            disabled: selectedEntities.length !== 2,
            onSelect: () =>
              addConstraint({
                id: nextConstraintId(),
                kind: 'equal',
                a: selectedEntities[0] ?? 0,
                b: selectedEntities[1] ?? 0,
              }),
          },
          {
            id: 'cad.constrain.tangent',
            label: 'Tangent',
            disabled: selectedEntities.length !== 2,
            onSelect: () =>
              addConstraint({
                id: nextConstraintId(),
                kind: 'tangent',
                a: selectedEntities[0] ?? 0,
                b: selectedEntities[1] ?? 0,
              }),
          },
          {
            id: 'cad.constrain.coincident',
            label: 'Coincident endpoints',
            disabled: selectedEntities.length !== 2,
            onSelect: () => {
              if (sketch?.kind !== 'sketch') return;
              const [first, second] = selectedEntities;
              if (first === undefined || second === undefined) return;
              const firstEntity = sketch.entities[first];
              const secondEntity = sketch.entities[second];
              if (!firstEntity || !secondEntity) return;
              let best: { a: CadPointRef; b: CadPointRef; distance: number } | null = null;
              for (const pa of ['start', 'end'] as const) {
                for (const pb of ['start', 'end'] as const) {
                  const [ax, ay] = entityPoint(firstEntity, pa);
                  const [bx, by] = entityPoint(secondEntity, pb);
                  const distance = Math.hypot(ax - bx, ay - by);
                  if (!best || distance < best.distance) {
                    best = {
                      a: { entity: first, point: pa },
                      b: { entity: second, point: pb },
                      distance,
                    };
                  }
                }
              }
              if (best)
                addConstraint({ id: nextConstraintId(), kind: 'coincident', a: best.a, b: best.b });
            },
          },
        ],
      },
      cadSolidToolbarAction(ctx),
      {
        id: 'cad.construct',
        label: 'Construct',
        icon: Square,
        submenu: [
          {
            id: 'cad.construct.planeOffset',
            label: 'Offset plane',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('plane'),
                kind: 'constructionPlane',
                name: 'Offset plane',
                mode: 'offset',
                basePlane: 'XY',
                offset: 20,
                visible: true,
              }),
          },
          {
            id: 'cad.construct.planeAngle',
            label: 'Plane at angle',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('plane'),
                kind: 'constructionPlane',
                name: 'Angled plane',
                mode: 'angle',
                basePlane: 'XY',
                offset: 0,
                angle: 45,
                rotationAxis: 'x',
                visible: true,
              }),
          },
          {
            id: 'cad.construct.planeMid',
            label: 'Midplane',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('plane'),
                kind: 'constructionPlane',
                name: 'Midplane',
                mode: 'midplane',
                basePlane: 'XY',
                offset: 0,
                offset2: 20,
                visible: true,
              }),
          },
          {
            id: 'cad.construct.planeTangent',
            label: 'Tangent plane (latest cylinder)',
            onSelect: () => {
              const cylinder = [...design.features]
                .reverse()
                .find((f) => f.kind === 'primitive' && f.shape === 'cylinder');
              const input =
                cylinder && cylinder.kind === 'primitive'
                  ? tangentPlaneFromPrimitive(cylinder)
                  : null;
              addSolidFeature(
                tangentPlaneFeature({
                  id: nextFeatureId('plane'),
                  name: 'Tangent plane',
                  ...(input ?? { radius: 10 }),
                }),
              );
            },
          },
          {
            id: 'cad.construct.axis',
            label: 'Construction axis',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('axis'),
                kind: 'constructionAxis',
                name: 'Axis',
                mode: 'two-points',
                origin: [0, 0, 0],
                end: [0, 0, 50],
                visible: true,
              }),
          },
          {
            id: 'cad.construct.point',
            label: 'Construction point',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('point'),
                kind: 'constructionPoint',
                name: 'Point',
                position: [0, 0, 20],
                visible: true,
              }),
          },
          {
            id: 'cad.construct.sketchOnPlane',
            label: 'Sketch on latest plane',
            disabled: !sketch || !design.features.some((f) => f.kind === 'constructionPlane'),
            onSelect: () => {
              const plane = [...design.features]
                .reverse()
                .find((f) => f.kind === 'constructionPlane');
              if (!sketch || !plane) return;
              applyDesign({
                ...design,
                features: design.features.map((f) =>
                  f.id === sketch.id && f.kind === 'sketch' ? { ...f, planeId: plane.id } : f,
                ),
              });
            },
          },
        ],
      },
      {
        id: 'cad.surface',
        label: 'Surface',
        icon: Circle,
        submenu: [
          {
            id: 'cad.surface.extrude',
            label: 'Extrude surface',
            disabled: !sketch,
            onSelect: () =>
              sketch &&
              addSolidFeature({
                id: nextFeatureId('surface'),
                kind: 'surfaceExtrude',
                name: 'Surface extrude',
                sketchId: sketch.id,
                depth: 20,
                operation: 'new',
              }),
          },
          {
            id: 'cad.surface.revolve',
            label: 'Revolve surface',
            disabled: !sketch,
            onSelect: () =>
              sketch &&
              addSolidFeature({
                id: nextFeatureId('surface'),
                kind: 'surfaceRevolve',
                name: 'Surface revolve',
                sketchId: sketch.id,
                axis: 'y',
                angle: 360,
                operation: 'new',
              }),
          },
          {
            id: 'cad.surface.loft',
            label: 'Loft surface',
            disabled: !sketch,
            onSelect: () =>
              sketch &&
              addSolidFeature({
                id: nextFeatureId('surface'),
                kind: 'surfaceLoft',
                name: 'Surface loft',
                sections: [
                  { sketchId: sketch.id, z: 0, scale: 1 },
                  { sketchId: sketch.id, z: 30, scale: 0.5 },
                ],
                ruled: true,
                operation: 'new',
              }),
          },
          {
            id: 'cad.surface.patch',
            label: 'Patch',
            disabled: !sketch,
            onSelect: () =>
              sketch &&
              addSolidFeature({
                id: nextFeatureId('patch'),
                kind: 'patch',
                name: 'Patch',
                sketchId: sketch.id,
                z: 0,
                operation: 'new',
              }),
          },
          {
            id: 'cad.surface.offset',
            label: 'Offset surface',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('offsetSurface'),
                kind: 'offsetSurface',
                name: 'Offset surface',
                distance: 2,
              }),
          },
          {
            id: 'cad.surface.thicken',
            label: 'Thicken',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('thicken'),
                kind: 'thicken',
                name: 'Thicken',
                thickness: 2,
                side: 'outside',
              }),
          },
          {
            id: 'cad.surface.stitch',
            label: 'Stitch',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('stitch'),
                kind: 'stitch',
                name: 'Stitch',
                tolerance: 0.001,
              }),
          },
          {
            id: 'cad.surface.unstitch',
            label: 'Unstitch',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('unstitch'),
                kind: 'unstitch',
                name: 'Unstitch',
              }),
          },
          {
            id: 'cad.surface.reverse',
            label: 'Reverse normal',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('reverseNormal'),
                kind: 'reverseNormal',
                name: 'Reverse normal',
              }),
          },
        ],
      },

      {
        id: 'cad.sheetMetal',
        label: 'Sheet Metal',
        icon: Square,
        submenu: [
          {
            id: 'cad.sheetMetal.flange',
            label: 'Base flange (sketch)',
            disabled: !sketch,
            onSelect: () =>
              sketch &&
              addSolidFeature({
                id: nextFeatureId('flange'),
                kind: 'flange',
                name: 'Base flange',
                sketchId: sketch.id,
                operation: 'new',
              }),
          },
          ...(['north', 'south', 'east', 'west'] as const).map((edge) => ({
            id: `cad.sheetMetal.edgeFlange.${edge}`,
            label: `Edge flange ${edge}`,
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('edgeFlange'),
                kind: 'edgeFlange' as const,
                name: `Edge flange ${edge}`,
                edges: [edge],
                height: 20,
                angle: 90,
              }),
          })),
          {
            id: 'cad.sheetMetal.edgeFlange.all',
            label: 'Edge flange all edges (tray)',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('edgeFlange'),
                kind: 'edgeFlange',
                name: 'Tray flanges',
                edges: ['north', 'south', 'east', 'west'],
                height: 20,
                angle: 90,
                cornerTreatment: 'miter',
              }),
          },
          {
            id: 'cad.sheetMetal.hem',
            label: 'Hem north (closed)',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('hem'),
                kind: 'hem',
                name: 'Hem',
                edge: 'north',
                hemType: 'closed',
                length: 10,
              }),
          },
          {
            id: 'cad.sheetMetal.contourFlange',
            label: 'Contour flange north',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('contourFlange'),
                kind: 'contourFlange',
                name: 'Contour flange',
                edge: 'north',
                profile: [
                  [0, 0],
                  [0, 15],
                  [10, 15],
                ],
              }),
          },
          {
            id: 'cad.sheetMetal.bend',
            label: 'Bend north edge',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('bend'),
                kind: 'bend',
                name: 'Bend',
                edge: 'north',
                distanceFromEdge: 24,
                angle: 90,
              }),
          },
          {
            id: 'cad.sheetMetal.punch',
            label: 'Punch slot',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('punch'),
                kind: 'punch',
                name: 'Punch',
                shape: 'slot',
                position: [0, 0],
                diameter: 6,
                size: 16,
              }),
          },
          {
            id: 'cad.sheetMetal.unfold',
            label: 'Unfold (flatten bends)',
            onSelect: () =>
              addSolidFeature({
                id: nextFeatureId('unfold'),
                kind: 'unfold',
                name: 'Unfold',
              }),
          },
        ],
      },

      {
        id: 'cad.exportStep',
        label: 'Export STEP',
        icon: Download,
        onSelect: () => void downloadStep(),
      },
      {
        id: 'cad.importStep',
        label: 'Import STEP',
        icon: Upload,
        onSelect: () => fileRef.current?.click(),
      },
    ],
  });
}
