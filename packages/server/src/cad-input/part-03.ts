/** Part 3 of 4 — split from ../cad-input.ts; entry re-exports all parts. */
import { z } from 'zod';
import { featureId, featureName, num, vec3 } from './part-01';

export const transformInput = z.object({ translation: vec3, rotation: vec3 });

export const simulationSelectorInput = z.object({
  kind: z.enum(['face', 'sphere', 'all']),
  axis: z.number().int().min(0).max(2).optional(),
  side: z.enum(['min', 'max']).optional(),
  centre: vec3.optional(),
  radius: num.positive().optional(),
});
export const simulationStudyInput = z.object({
  id: featureId,
  name: featureName,
  type: z.enum([
    'static',
    'nonlinear',
    'modal',
    'thermal',
    'thermal-transient',
    'thermal-stress',
    'buckling',
    'fatigue',
    'shape-optimisation',
  ]),
  materialId: featureId.optional(),
  divisions: z.number().int().min(2).max(14).optional(),
  loads: z
    .array(
      z.object({
        id: featureId,
        kind: z.enum([
          'force',
          'pressure',
          'moment',
          'gravity',
          'remote-force',
          'bearing',
          'temperature',
          'heat-flux',
          'heat-source',
        ]),
        selector: simulationSelectorInput,
        vector: vec3.optional(),
        magnitude: num.optional(),
      }),
    )
    .max(100)
    .optional(),
  constraints: z
    .array(
      z.object({
        id: featureId,
        kind: z.enum(['fixed', 'pinned', 'frictionless', 'prescribed']),
        selector: simulationSelectorInput,
        displacement: vec3.optional(),
      }),
    )
    .max(100)
    .optional(),
  contacts: z
    .array(
      z.object({
        id: featureId,
        kind: z.enum(['bonded', 'separation', 'sliding', 'shrink-fit']),
        a: simulationSelectorInput,
        b: simulationSelectorInput,
      }),
    )
    .max(50)
    .optional(),
  connectors: z
    .array(
      z.object({
        id: featureId,
        kind: z.enum(['bolt', 'pin', 'spring', 'rigid-link']),
        a: simulationSelectorInput,
        b: simulationSelectorInput,
        stiffness: num.min(0).optional(),
      }),
    )
    .max(50)
    .optional(),
  suppressFeatureIds: z.array(featureId).max(1000).optional(),
  ambientC: num.optional(),
  timeSteps: z.number().int().min(1).max(100).optional(),
  durationS: num.positive().optional(),
  cycles: num.positive().optional(),
  massTargetFraction: num.min(0).max(1).optional(),
  preserveSelectors: z.array(simulationSelectorInput).max(50).optional(),
  deformedScale: num.min(0).optional(),
});

export const generativeLoadInput = z.object({
  id: featureId,
  kind: z.enum([
    'force',
    'pressure',
    'moment',
    'gravity',
    'remote-force',
    'bearing',
    'temperature',
    'heat-flux',
    'heat-source',
  ]),
  selector: simulationSelectorInput,
  vector: vec3.optional(),
  magnitude: num.optional(),
});
export const generativeConstraintInput = z.object({
  id: featureId,
  kind: z.enum(['fixed', 'pinned', 'frictionless', 'prescribed']),
  selector: simulationSelectorInput,
  displacement: vec3.optional(),
});
export const generativeStudyInput = z.object({
  id: featureId,
  name: featureName,
  divisions: z.number().int().min(3).max(12).optional(),
  preserveSelectors: z.array(simulationSelectorInput).max(50).optional(),
  obstacleSelectors: z.array(simulationSelectorInput).max(50).optional(),
  loadCases: z
    .array(
      z.object({
        id: featureId,
        name: featureName,
        loads: z.array(generativeLoadInput).max(100),
        constraints: z.array(generativeConstraintInput).max(100),
      }),
    )
    .max(10),
  manufacturing: z
    .array(
      z.object({
        id: featureId,
        method: z.enum([
          'additive',
          'milling-3axis',
          'milling-5axis',
          'casting',
          'die-casting',
          'unrestricted',
        ]),
        direction: vec3.optional(),
        overhangAngleDeg: num.min(0).max(90).optional(),
        toolAccessDirections: z.array(vec3).max(6).optional(),
        minToolRadiusMm: num.min(0).optional(),
      }),
    )
    .max(6),
  materialCandidates: z
    .array(z.object({ materialId: featureId, costPerKg: num.min(0).optional() }))
    .max(6),
  objective: z.enum(['minimise-mass', 'maximise-stiffness']),
  safetyFactorTarget: num.positive().optional(),
  massTargetFraction: num.min(0).max(1).optional(),
  iterations: z.number().int().min(1).max(20).optional(),
});

export const camBoundsInput = z.object({ min: vec3, max: vec3 });
export const camToolInput = z.object({
  id: featureId,
  name: featureName,
  kind: z.enum([
    'flat-endmill',
    'ball-endmill',
    'bull-nose',
    'drill',
    'tap',
    'chamfer',
    'v-bit',
    'turning',
    'boring-bar',
  ]),
  diameterMm: num.positive(),
  cornerRadiusMm: num.min(0).optional(),
  flutes: z.number().int().min(1).max(12),
  fluteLengthMm: num.positive(),
  overallLengthMm: num.positive(),
  material: z.enum(['carbide', 'hss', 'ceramic']),
  holderDiameterMm: num.positive(),
  holderLengthMm: num.positive(),
  stickOutMm: num.positive(),
  toolNumber: z.number().int().min(0).max(999),
  threadPitchMm: num.positive().optional(),
  angleDeg: num.min(1).max(179).optional(),
});
export const camGeometryInput = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('rect'),
    x: num,
    y: num,
    width: num.positive(),
    height: num.positive(),
  }),
  z.object({ kind: z.literal('circle'), cx: num, cy: num, radius: num.positive() }),
  z.object({
    kind: z.literal('polygon'),
    points: z
      .array(z.tuple([num, num]))
      .min(3)
      .max(2000),
  }),
  z.object({
    kind: z.literal('points'),
    points: z
      .array(z.tuple([num, num]))
      .min(1)
      .max(2000),
  }),
  z.object({
    kind: z.literal('polyline'),
    points: z
      .array(z.tuple([num, num]))
      .min(2)
      .max(5000),
    closed: z.boolean().optional(),
  }),
]);
export const camSurfaceInput = z.object({
  kind: z.enum(['dome', 'dish', 'wave', 'saddle', 'plane', 'heightfield']),
  amplitudeMm: num.min(0).optional(),
  wavelengthMm: num.positive().optional(),
  baseZMm: num.optional(),
  grid: z.array(z.array(num).max(200)).max(200).optional(),
  gridBounds: z.tuple([num, num, num, num]).optional(),
});
export const camOperationParams = {
  toolId: featureId,
  topZMm: num.optional(),
  depthMm: num.positive(),
  stepdownMm: num.positive().optional(),
  stepoverFraction: num.min(0.01).max(1).optional(),
  stockToLeaveMm: num.min(0).optional(),
  feedMmMin: num.positive().optional(),
  plungeFeedMmMin: num.positive().optional(),
  spindleRpm: num.positive().optional(),
  safeZMm: num.min(0).optional(),
  compensation: z.enum(['computer', 'control', 'wear', 'none']).optional(),
  leadInMm: num.min(0).optional(),
  leadOutMm: num.min(0).optional(),
  tabs: z
    .object({
      count: z.number().int().min(0).max(50),
      widthMm: num.positive(),
      heightMm: num.min(0),
    })
    .optional(),
  drillCycle: z
    .enum(['drill', 'peck', 'chip-break', 'ream', 'bore', 'counterbore', 'tap'])
    .optional(),
  peckMm: num.positive().optional(),
  pitchMm: num.positive().optional(),
  finishingPasses: z.number().int().min(0).max(10).optional(),
  rampAngleDeg: num.min(0).max(45).optional(),
  suppressed: z.boolean().optional(),
  surface: camSurfaceInput.optional(),
  angleDeg: num.min(-360).max(360).optional(),
  scallopHeightMm: num.positive().optional(),
  slopeThresholdDeg: num.min(0).max(90).optional(),
  restStockTopMm: num.optional(),
  workPlane: z
    .object({ tiltDeg: num.min(-180).max(180), rotateDeg: num.min(-360).max(360) })
    .optional(),
  toolAxisTiltDeg: num.min(0).max(90).optional(),
  maxToolAxisDeg: num.min(0).max(90).optional(),
  flowWidthMm: num.positive().optional(),
  threadSide: z.enum(['internal', 'external']).optional(),
  threadStarts: z.number().int().min(1).max(8).optional(),
  infeed: z.enum(['radial', 'flank', 'modified-flank']).optional(),
  grooveZMm: num.optional(),
  grooveWidthMm: num.positive().optional(),
  parting: z.boolean().optional(),
  grooves: z
    .array(z.object({ zMm: num, widthMm: num.positive(), depthMm: num.min(0) }))
    .max(100)
    .optional(),
  liveToolMode: z.enum(['face-contour', 'cross-drill']).optional(),
  probeKind: z.enum(['surface', 'edge', 'bore']).optional(),
  probeApproachMm: num.positive().optional(),
};
export const camOperationKind = z.enum([
  'face',
  'adaptive-clearing',
  'pocket',
  'contour',
  'slot',
  'thread-mill',
  'bore',
  'engrave',
  'trace',
  'chamfer',
  'drill',
  'adaptive-3d',
  'horizontal-clearing',
  'parallel-finishing',
  'contour-finishing',
  'scallop-finishing',
  'pencil-finishing',
  'radial-finishing',
  'spiral-finishing',
  'morphed-spiral',
  'flow-finishing',
  'steep-shallow',
  'flat-finishing',
  'indexed-3plus2',
  'swarf',
  'multi-axis-contour',
  'turn-rough',
  'turn-finish',
  'groove-part',
  'thread-turn',
  'turn-drill',
  'live-tool',
  'subspindle-transfer',
  'probe',
]);
export const camSetupInput = z.object({
  id: featureId,
  name: featureName,
  stock: z.object({
    kind: z.enum(['box', 'cylinder', 'from-body']),
    sizeMm: vec3,
    offsetMm: vec3,
    originMm: vec3.optional(),
  }),
  wcs: z.object({
    originMm: vec3,
    axes: z.string().regex(/^[xyz]{3}$/),
    offsetCode: z.string().max(10).optional(),
  }),
  machineId: featureId,
  materialId: featureId,
  fixtureName: featureName.optional(),
  fixtureBounds: z.array(camBoundsInput).max(50).optional(),
  avoidBounds: z.array(camBoundsInput).max(50).optional(),
  lathe: z
    .object({
      chuckDiameterMm: num.positive(),
      chuckLengthMm: num.positive(),
      stockDiameterMm: num.positive(),
      stockLengthMm: num.positive(),
      maxSpindleRpm: num.positive(),
      subSpindle: z.boolean().optional(),
      subChuckDiameterMm: num.positive().optional(),
    })
    .optional(),
  operations: z
    .array(
      z.object({
        id: featureId,
        name: featureName,
        kind: camOperationKind,
        geometry: camGeometryInput,
        ...camOperationParams,
      }),
    )
    .max(200),
  generatedHash: z.string().max(64).optional(),
});
export const camTemplateInput = z.object({
  id: featureId,
  name: featureName,
  kind: camOperationKind,
  params: z.object({
    ...camOperationParams,
    toolId: featureId.optional(),
    depthMm: num.positive().optional(),
  }),
});

export const drawingText = z.string().max(2000);
export const drawingRecord = z.record(z.string().max(100), drawingText);
export const drawingInput = z.object({
  id: featureId,
  name: featureName,
  standard: z.enum(['ISO', 'ASME']),
  source: z.enum(['design', 'assembly']),
  sheets: z
    .array(
      z.object({
        id: featureId,
        name: featureName,
        preset: z.enum([
          'A0',
          'A1',
          'A2',
          'A3',
          'A4',
          'ANSI-A',
          'ANSI-B',
          'ANSI-C',
          'ANSI-D',
          'ANSI-E',
          'custom',
        ]),
        customWidthMm: num.positive().optional(),
        customHeightMm: num.positive().optional(),
        orientation: z.enum(['landscape', 'portrait']).optional(),
        border: z.boolean().optional(),
        zones: z.boolean().optional(),
        revisionTable: z.boolean().optional(),
        printCalibration: z.boolean().optional(),
        titleBlock: z
          .object({
            template: z.string().min(1).max(100),
            fields: drawingRecord,
            customFields: drawingRecord.optional(),
          })
          .optional(),
      }),
    )
    .min(1)
    .max(50),
  views: z
    .array(
      z.object({
        id: featureId,
        name: featureName,
        sheetId: featureId,
        kind: z.enum([
          'base',
          'projected',
          'section',
          'detail',
          'auxiliary',
          'break',
          'broken-out-section',
          'exploded',
          'flat-pattern',
        ]),
        parentViewId: featureId.optional(),
        projectedDirection: z.enum(['up', 'down', 'left', 'right']).optional(),
        orientation: z.enum([
          'front',
          'back',
          'top',
          'bottom',
          'right',
          'left',
          'isometric',
          'custom',
        ]),
        normal: vec3.optional(),
        up: vec3.optional(),
        position: z.tuple([num, num]),
        scale: num.positive().max(100),
        style: z.enum(['hidden-lines', 'no-hidden-lines', 'shaded', 'shaded-hidden']),
        tangentEdges: z.enum(['show', 'hide', 'phantom']).optional(),
        interferenceDisplay: z.boolean().optional(),
        threadCosmetic: z.boolean().optional(),
        centreMarks: z.boolean().optional(),
        centreLines: z.boolean().optional(),
        sketchOverlay: z.boolean().optional(),
        section: z
          .object({
            planeNormal: vec3.optional(),
            offsetMm: num,
            mode: z.enum(['full', 'half', 'offset', 'broken-out']),
            keepSide: z.enum(['below', 'above']).optional(),
            offsetSteps: z
              .array(z.object({ untilXMm: num, offsetMm: num }))
              .max(50)
              .optional(),
            label: z.string().min(1).max(10),
            hatchPattern: z.enum(['ansi31', 'cross', 'dots', 'none']).optional(),
            hatchAngleDeg: num.optional(),
            hatchScaleMm: num.positive().optional(),
          })
          .optional(),
        detail: z
          .object({
            shape: z.enum(['circle', 'rectangle']),
            centre: vec3,
            radiusMm: num.positive().optional(),
            widthMm: num.positive().optional(),
            heightMm: num.positive().optional(),
            label: z.string().min(1).max(10),
          })
          .optional(),
        break: z
          .object({
            axis: z.enum(['horizontal', 'vertical']),
            fromMm: num,
            toMm: num,
            gapMm: num.min(0).optional(),
            style: z.enum(['straight', 'curved', 'zigzag']),
          })
          .optional(),
        exploded: z
          .object({
            factor: num.min(0).max(10),
            offsets: z.record(featureId, vec3).optional(),
            storyboardId: featureId.optional(),
            storyboardTimeSec: num.min(0).max(600).optional(),
          })
          .optional(),
        flatPattern: z.object({ bendAnnotations: z.boolean().optional() }).optional(),
      }),
    )
    .max(200),
  dimensions: z
    .array(
      z.object({
        id: featureId,
        viewId: featureId,
        kind: z.enum([
          'linear-horizontal',
          'linear-vertical',
          'linear-aligned',
          'ordinate',
          'diameter',
          'radius',
          'angle',
          'arc-length',
          'baseline',
          'chain',
        ]),
        points: z.array(vec3).max(100),
        holeFeatureId: featureId.optional(),
        offsetMm: num.optional(),
        prefix: z.string().max(50).optional(),
        suffix: z.string().max(50).optional(),
        overrideValue: z.string().max(100).optional(),
        precision: z.number().int().min(0).max(6).optional(),
        tolerance: z
          .object({
            mode: z.enum(['none', 'symmetric', 'deviation', 'limits', 'fit']),
            plusMm: num.min(0).optional(),
            minusMm: num.min(0).optional(),
            upperMm: num.optional(),
            lowerMm: num.optional(),
            fitClass: z.string().max(20).optional(),
          })
          .optional(),
      }),
    )
    .max(1000),
  annotations: z
    .array(
      z.object({
        id: featureId,
        viewId: featureId.optional(),
        kind: z.enum([
          'gdt',
          'datum',
          'surface-texture',
          'weld',
          'leader',
          'balloon',
          'note',
          'revision-cloud',
        ]),
        position: z.tuple([num, num]),
        anchor: vec3.optional(),
        text: drawingText.optional(),
        symbol: z.string().max(50).optional(),
        toleranceMm: num.min(0).optional(),
        datums: z.array(z.string().max(10)).max(3).optional(),
        modifiers: z.array(z.string().max(30)).max(10).optional(),
        datumLetter: z.string().max(10).optional(),
        raMicrometers: num.positive().optional(),
        lay: z.string().max(20).optional(),
        cutoffMm: num.positive().optional(),
        weldType: z.enum(['fillet', 'groove', 'spot', 'plug', 'seam']).optional(),
        weldSizeMm: num.min(0).optional(),
        weldLengthMm: num.min(0).optional(),
        tailNote: drawingText.optional(),
        bomItem: z.number().int().min(1).max(10000).optional(),
        instanceId: featureId.optional(),
        cloudPoints: z
          .array(z.tuple([num, num]))
          .max(100)
          .optional(),
        deltaTag: z.string().max(10).optional(),
      }),
    )
    .max(1000),
  tables: z
    .object({
      bom: z
        .object({
          enabled: z.boolean(),
          mode: z.enum(['structured', 'parts-only']),
          sort: z.enum(['item', 'name', 'quantity', 'mass']),
          groupBy: z.enum(['none', 'material', 'definition']).optional(),
          position: z.tuple([num, num]),
        })
        .optional(),
      holeTable: z.object({ enabled: z.boolean(), position: z.tuple([num, num]) }).optional(),
      bendTable: z.object({ enabled: z.boolean(), position: z.tuple([num, num]) }).optional(),
    })
    .optional(),
  revisions: z
    .array(
      z.object({
        rev: z.string().min(1).max(20),
        date: z.string().max(30),
        description: drawingText,
        author: z.string().max(100).optional(),
        approvedBy: z.string().max(100).optional(),
      }),
    )
    .max(100)
    .optional(),
  properties: drawingRecord.optional(),
  generalTolerance: z.enum(['fine', 'medium', 'coarse', 'very-coarse']).optional(),
  generatedHash: z.string().max(64).optional(),
  generatedAt: z.string().max(40).optional(),
});

export const vec3Input = z.tuple([num, num, num]);
