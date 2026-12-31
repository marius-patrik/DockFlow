/** Part 2 of 4 — split from ../cad-input.ts; entry re-exports all parts. */
import { z } from 'zod';
import {
  constraintInput,
  edgeSelector,
  entityInput,
  featureId,
  featureName,
  num,
  operation,
  sheetEdge,
  sketchHostInput,
  solidBase,
  threadSpecInput,
  vec3,
} from './part-01';

export const featureInput = z.discriminatedUnion('kind', [
  z.object({
    id: featureId,
    kind: z.literal('sketch'),
    name: featureName,
    plane: z.enum(['XY', 'XZ', 'YZ']),
    planeId: featureId.optional(),
    host: sketchHostInput.optional(),
    orientation: z
      .object({ flipNormal: z.boolean().optional(), swapAxes: z.boolean().optional() })
      .optional(),
    visible: z.boolean().optional(),
    componentId: featureId.optional(),
    entities: z.array(entityInput).max(10000),
    constraints: z.array(constraintInput).max(10000).optional(),
    points: z
      .array(
        z.object({
          id: featureId,
          x: num,
          y: num,
          role: z.enum(['construction', 'reference']),
        }),
      )
      .max(10000)
      .optional(),
    texts: z
      .array(
        z.object({
          id: featureId,
          text: z.string().max(200),
          x: num,
          y: num,
          height: num.positive(),
          font: z.string().max(100),
          bold: z.boolean().optional(),
          italic: z.boolean().optional(),
          align: z.enum(['left', 'centre', 'right']),
          pathEntityIndex: z.number().int().min(0).max(9999).optional(),
        }),
      )
      .max(1000)
      .optional(),
    reference3d: z
      .array(
        z.object({
          id: featureId,
          kind: z.enum(['point', 'line', 'polyline']),
          points: z.array(z.tuple([num, num, num])).max(10000),
        }),
      )
      .max(1000)
      .optional(),
  }),
  z.object({
    ...solidBase,
    kind: z.literal('extrude'),
    sketchId: featureId,
    depth: num.refine((value) => value !== 0, 'depth must be non-zero'),
    extent: z.enum(['distance', 'symmetric', 'two-sided', 'through-all', 'to-object']).optional(),
    depth2: num.optional(),
    targetZ: num.optional(),
    thinWall: num.optional(),
    thinSide: z.enum(['inside', 'outside', 'both']).optional(),
    taperAngle: num.optional(),
    operation,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('revolve'),
    sketchId: featureId,
    axis: z.enum(['x', 'y']),
    angle: num,
    symmetric: z.boolean().optional(),
    operation,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('primitive'),
    shape: z.enum(['box', 'cylinder', 'sphere', 'cone', 'torus']),
    size: vec3,
    origin: vec3,
    operation,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('fillet'),
    radius: num,
    edges: edgeSelector,
    mode: z.enum(['constant', 'variable', 'chord', 'face', 'full-round']).optional(),
    radiusEnd: num.optional(),
    stations: z
      .array(z.object({ at: num, radius: num }))
      .max(16)
      .optional(),
    chordLength: num.optional(),
    dihedralDeg: num.optional(),
    faceSet: z.enum(['top', 'bottom', 'side']).optional(),
    cornerSetback: num.optional(),
    setbackRadius: num.optional(),
    tangentChain: z.boolean().optional(),
    continuity: z.enum(['tangent', 'curvature']).optional(),
  }),
  z.object({
    ...solidBase,
    kind: z.literal('chamfer'),
    distance: num,
    distance2: num.optional(),
    edges: edgeSelector,
    mode: z.enum(['equal', 'two-distance', 'distance-angle']).optional(),
    angleDeg: num.optional(),
    flip: z.boolean().optional(),
    tangentChain: z.boolean().optional(),
  }),
  z.object({
    ...solidBase,
    kind: z.literal('shell'),
    thickness: num,
    direction: z.enum(['inside', 'outside']).optional(),
    openFaces: z.enum(['top', 'bottom', 'top-bottom', 'none']),
  }),
  z.object({
    ...solidBase,
    kind: z.literal('draft'),
    angle: num,
    pullAxis: z.enum(['x', 'y', 'z']).optional(),
    flip: z.boolean().optional(),
    partingOffset: num.optional(),
    split: z.boolean().optional(),
    angle2: num.optional(),
  }),
  z.object({
    ...solidBase,
    kind: z.literal('hole'),
    position: z.tuple([num, num]),
    diameter: num,
    depth: num,
    throughAll: z.boolean().optional(),
    holeType: z.enum(['simple', 'counterbore', 'countersink', 'spotface']),
    counterboreDiameter: num.optional(),
    counterboreDepth: num.optional(),
    countersinkDiameter: num.optional(),
    countersinkAngle: num.optional(),
    drillPointAngle: num.optional(),
    fit: z.enum(['none', 'clearance', 'tapped', 'threaded']).optional(),
    clearanceGrade: z.enum(['close', 'normal', 'free']).optional(),
    thread: threadSpecInput.optional(),
    depthType: z.enum(['distance', 'through-all', 'to-object']).optional(),
    targetZ: num.optional(),
    placements: z
      .array(z.tuple([num, num]))
      .max(512)
      .optional(),
    concentric: z
      .object({
        centre: z.tuple([num, num]),
        radius: num.positive(),
        count: z.number().int().min(1).max(64),
      })
      .optional(),
  }),
  z.object({
    ...solidBase,
    kind: z.literal('thread'),
    position: z.tuple([num, num]),
    mode: z.enum(['cosmetic', 'modelled']),
    internal: z.boolean(),
    thread: threadSpecInput,
    lengthType: z.enum(['full', 'partial']),
    length: num.optional(),
    offset: num.optional(),
  }),
  z.object({
    ...solidBase,
    kind: z.literal('mirror'),
    plane: z.enum(['XY', 'XZ', 'YZ']),
    offset: num,
    operation,
    planePoint: vec3.optional(),
    planeNormal: vec3.optional(),
    face: z.enum(['top', 'bottom', 'front', 'back', 'left', 'right']).optional(),
    targetType: z.enum(['feature', 'body', 'component']).optional(),
  }),
  z.object({
    ...solidBase,
    kind: z.literal('pattern'),
    patternType: z.enum(['rectangular', 'circular', 'path']),
    counts: z.tuple([z.number().int(), z.number().int(), z.number().int()]).optional(),
    spacing: vec3.optional(),
    count: z.number().int().optional(),
    totalAngle: num.optional(),
    axis: z.enum(['x', 'y', 'z']).optional(),
    suppressedInstances: z.array(z.number().int().min(0).max(100000)).max(10000).optional(),
    spacingType: z.enum(['spacing', 'extent']).optional(),
    extent: vec3.optional(),
    directions: z.tuple([vec3, vec3]).optional(),
    path: z.array(vec3).max(1000).optional(),
    pathSpacing: num.optional(),
    pathExtent: num.optional(),
    orientation: z.enum(['tangent', 'fixed']).optional(),
    targetType: z.enum(['feature', 'body', 'component']).optional(),
    computeType: z.enum(['optimised', 'identical', 'adjust']).optional(),
  }),
  z.object({ ...solidBase, kind: z.literal('scale'), factors: vec3, origin: vec3 }),
  z.object({
    ...solidBase,
    kind: z.literal('move'),
    translation: vec3,
    rotationAxis: z.enum(['x', 'y', 'z']).optional(),
    rotationAngle: num.optional(),
    copy: z.boolean().optional(),
    fromPoint: vec3.optional(),
    toPoint: vec3.optional(),
    rotationPoint: vec3.optional(),
  }),
  z.object({
    ...solidBase,
    kind: z.literal('combine'),
    operation: z.enum(['join', 'cut', 'intersect']),
    toolShape: z.enum(['box', 'cylinder', 'sphere', 'cone', 'torus']),
    toolSize: vec3,
    toolOrigin: vec3,
    keepTool: z.boolean().optional(),
  }),
  z.object({
    ...solidBase,
    kind: z.literal('align'),
    axis: z.enum(['x', 'y', 'z']),
    face: z.enum(['min', 'max', 'centre']),
    target: num,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('sweep'),
    sketchId: featureId,
    path: z.array(vec3).min(2).max(1000),
    orientation: z.enum(['perpendicular', 'parallel', 'fixed-twist']).optional(),
    twistAngle: num.optional(),
    scaleEnd: num.optional(),
    operation,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('loft'),
    sections: z
      .array(z.object({ sketchId: featureId, z: num, scale: num.optional() }))
      .min(2)
      .max(100),
    ruled: z.boolean().optional(),
    guideRails: z
      .array(z.object({ points: z.array(vec3).min(2).max(1000) }))
      .max(16)
      .optional(),
    centreline: z.array(vec3).min(2).max(1000).optional(),
    startCondition: z.enum(['free', 'tangent', 'smooth']).optional(),
    endCondition: z.enum(['free', 'tangent', 'smooth']).optional(),
    startMagnitude: num.optional(),
    endMagnitude: num.optional(),
    operation,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('coil'),
    radius: num,
    endRadius: num.optional(),
    height: num,
    revolutions: num,
    sectionDiameter: num,
    sectionShape: z.enum(['circle', 'square']).optional(),
    handedness: z.enum(['right', 'left']).optional(),
    origin: vec3,
    operation,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('pipe'),
    path: z.array(vec3).min(2).max(1000),
    diameter: num,
    hollowThickness: num.optional(),
    operation,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('split'),
    plane: z.enum(['XY', 'XZ', 'YZ']),
    offset: num,
    keep: z.enum(['both', 'positive', 'negative']),
  }),
  z.object({
    ...solidBase,
    kind: z.literal('constructionPlane'),
    mode: z.enum(['offset', 'angle', 'three-points', 'midplane', 'tangent']),
    basePlane: z.enum(['XY', 'XZ', 'YZ']),
    offset: num,
    offset2: num.optional(),
    angle: num.optional(),
    rotationAxis: z.enum(['x', 'y', 'z']).optional(),
    points: z.tuple([vec3, vec3, vec3]).optional(),
    tangentCylinder: z
      .object({
        centre: vec3,
        axis: vec3,
        radius: num,
        angleDeg: num,
        flip: z.boolean().optional(),
      })
      .optional(),
    visible: z.boolean().optional(),
  }),
  z.object({
    ...solidBase,
    kind: z.literal('constructionAxis'),
    mode: z.enum(['two-points', 'origin', 'direction']),
    origin: vec3,
    end: vec3.optional(),
    axis: z.enum(['x', 'y', 'z']).optional(),
    visible: z.boolean().optional(),
  }),
  z.object({
    ...solidBase,
    kind: z.literal('constructionPoint'),
    position: vec3,
    visible: z.boolean().optional(),
  }),
  z.object({
    ...solidBase,
    kind: z.literal('surfaceExtrude'),
    sketchId: featureId,
    depth: num,
    operation,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('surfaceRevolve'),
    sketchId: featureId,
    axis: z.enum(['x', 'y']),
    angle: num,
    operation,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('surfaceLoft'),
    sections: z
      .array(z.object({ sketchId: featureId, z: num, scale: num.optional() }))
      .min(2)
      .max(100),
    ruled: z.boolean().optional(),
    operation,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('surfaceSweep'),
    sketchId: featureId,
    path: z.array(vec3).min(2).max(512),
    railScale: num.optional(),
    operation,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('patch'),
    sketchId: featureId,
    z: num,
    edgeCondition: z.enum(['free', 'tangent', 'curvature']).optional(),
    guidePoints: z.array(vec3).max(512).optional(),
    boundary: z.array(vec3).max(1000).optional(),
    edgeConditions: z
      .array(z.enum(['free', 'tangent', 'curvature', 'g0', 'g1', 'g2']))
      .max(1000)
      .optional(),
    guides: z.array(z.array(vec3).max(1000)).max(16).optional(),
    operation,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('ruledSurface'),
    sections: z
      .array(z.object({ sketchId: featureId, z: num, scale: num.optional() }))
      .length(2)
      .optional(),
    edgeA: z.array(vec3).min(2).max(1000).optional(),
    edgeB: z.array(vec3).min(2).max(1000).optional(),
    directionType: z.enum(['normal', 'tangent', 'sweep']).optional(),
    direction: vec3.optional(),
    distance: num.optional(),
    tangentShift: num.optional(),
    operation,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('trimSurface'),
    plane: z.enum(['XY', 'XZ', 'YZ']).optional(),
    offset: num.optional(),
    keep: z.enum(['positive', 'negative', 'both']).optional(),
    tool: z.enum(['curve', 'sketch', 'face', 'plane']).optional(),
    keepSide: z.enum(['inside', 'outside', 'both']).optional(),
    curve: z.array(vec3).max(1000).optional(),
    sketchId: featureId.optional(),
    z: num.optional(),
    face: z.enum(['top', 'bottom', 'front', 'back', 'left', 'right']).optional(),
    planePoint: vec3.optional(),
    planeNormal: vec3.optional(),
  }),
  z.object({
    ...solidBase,
    kind: z.literal('extendSurface'),
    distance: num.optional(),
    extensionType: z.enum(['natural', 'linear']).optional(),
    edge: z.enum(['north', 'south', 'east', 'west']).optional(),
    edgePoints: z.array(vec3).max(1000).optional(),
    toPoint: vec3.optional(),
    direction: vec3.optional(),
  }),
  z.object({ ...solidBase, kind: z.literal('surfaceFillet'), radius: num }),
  z.object({ ...solidBase, kind: z.literal('surfaceChamfer'), distance: num }),
  z.object({
    ...solidBase,
    kind: z.literal('splitSurface'),
    plane: z.enum(['XY', 'XZ', 'YZ']),
    offset: num,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('form'),
    primitive: z.enum(['box', 'cylinder', 'sphere', 'torus', 'quadball', 'plane', 'pipe']),
    size: vec3,
    origin: vec3.optional(),
    segments: z.tuple([num, num]).optional(),
    sourceFace: z.enum(['top', 'bottom']).optional(),
    displayMode: z.enum(['smooth', 'box', 'smoothBox']).optional(),
    selectionMode: z.enum(['face', 'edge', 'vertex']).optional(),
    operations: z
      .array(
        z.discriminatedUnion('op', [
          z.object({
            op: z.literal('edit'),
            selection: z.array(num).max(4096),
            selectionMode: z.enum(['face', 'edge', 'vertex']).optional(),
            translation: vec3.optional(),
            rotationAxis: z.enum(['x', 'y', 'z']).optional(),
            rotationAngle: num.optional(),
            scale: vec3.optional(),
            falloffRadius: num.optional(),
          }),
          z.object({ op: z.literal('insertEdge'), edge: z.tuple([num, num]) }),
          z.object({
            op: z.literal('insertPoint'),
            face: num,
            u: num.optional(),
            v: num.optional(),
          }),
          z.object({ op: z.literal('subdivide'), faces: z.array(num).max(4096).optional() }),
          z.object({
            op: z.literal('bridge'),
            a: z.array(num).max(1024),
            b: z.array(num).max(1024),
          }),
          z.object({ op: z.literal('fillHole'), loop: z.array(num).max(1024).optional() }),
          z.object({
            op: z.literal('crease'),
            edges: z.array(z.tuple([num, num])).max(4096),
            creased: z.boolean().optional(),
          }),
          z.object({ op: z.literal('weld'), vertices: z.array(num).max(4096) }),
          z.object({
            op: z.literal('mergeEdges'),
            a: z.tuple([num, num]),
            b: z.tuple([num, num]),
          }),
          z.object({
            op: z.literal('symmetry'),
            plane: z.enum(['XY', 'XZ', 'YZ']).optional(),
            offset: num.optional(),
            clear: z.boolean().optional(),
          }),
          z.object({
            op: z.literal('circularSymmetry'),
            axis: z.enum(['x', 'y', 'z']).optional(),
            count: num,
          }),
          z.object({
            op: z.literal('thicken'),
            thickness: num,
            direction: z.enum(['inside', 'outside', 'both']).optional(),
          }),
          z.object({
            op: z.literal('pull'),
            referencePoints: z.array(vec3).max(4096),
            strength: num.optional(),
          }),
          z.object({ op: z.literal('convert'), target: z.enum(['solid', 'surface']) }),
        ]),
      )
      .max(1024)
      .optional(),
    body: z
      .object({
        vertices: z.array(vec3).max(20000),
        faces: z.array(z.array(z.number().int().min(0).max(20000)).min(3).max(64)).max(20000),
        creases: z
          .array(z.tuple([z.number().int().min(0), z.number().int().min(0)]))
          .max(20000)
          .optional(),
        symmetry: z
          .union([
            z.object({ kind: z.literal('mirror'), plane: z.enum(['XY', 'XZ', 'YZ']) }),
            z.object({ kind: z.literal('circular'), axis: z.enum(['x', 'y', 'z']), count: num }),
          ])
          .nullable()
          .optional(),
        displayMode: z.enum(['smooth', 'box', 'smoothBox']).optional(),
      })
      .optional(),
    finish: z.enum(['solid', 'surface']).optional(),
    thickenMm: num.optional(),
    thickenDirection: z.enum(['inside', 'outside', 'both']).optional(),
    subdivision: num.optional(),
    operation,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('sweepSurface'),
    profile: z.array(vec3).max(1000).optional(),
    sketchId: featureId.optional(),
    path: z.array(vec3).min(2).max(1000),
    rails: z.array(z.array(vec3).max(1000)).max(2).optional(),
    orientation: z.enum(['tangent', 'fixed']).optional(),
    operation,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('untrimSurface'),
    targetFeatureId: featureId,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('offsetSurface'),
    distance: num,
    flip: z.boolean().optional(),
  }),
  z.object({ ...solidBase, kind: z.literal('reverseNormal') }),
  z.object({ ...solidBase, kind: z.literal('stitch'), tolerance: num }),
  z.object({ ...solidBase, kind: z.literal('unstitch') }),
  z.object({
    ...solidBase,
    kind: z.literal('thicken'),
    thickness: num,
    side: z.enum(['inside', 'outside', 'both']).optional(),
  }),
  z.object({
    ...solidBase,
    kind: z.literal('rib'),
    sketchId: featureId,
    ribType: z.enum(['rib', 'web']).optional(),
    thickness: num,
    depth: num,
    operation,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('emboss'),
    sketchId: featureId,
    mode: z.enum(['emboss', 'deboss']).optional(),
    depth: num.positive(),
    taperAngle: num.optional(),
    cylinder: z
      .object({
        centre: z.tuple([num, num]),
        radius: num.positive(),
        angleDeg: num.optional(),
      })
      .optional(),
    operation,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('offsetFace'),
    face: z.enum(['top', 'bottom']),
    distance: num,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('replaceFace'),
    face: z.enum(['top', 'bottom']),
    targetZ: num,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('splitFace'),
    plane: z.enum(['XY', 'XZ', 'YZ']),
    offset: num,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('flange'),
    sketchId: featureId,
    thickness: num.optional(),
    operation,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('edgeFlange'),
    edges: z.array(sheetEdge).min(1).max(4),
    height: num,
    angle: num.optional(),
    bendRadius: num.optional(),
    thickness: num.optional(),
    bendPosition: z.enum(['inside', 'outside', 'tangent']).optional(),
    reliefWidth: num.optional(),
    cornerTreatment: z.enum(['miter', 'overlap']).optional(),
  }),
  z.object({
    ...solidBase,
    kind: z.literal('hem'),
    edge: sheetEdge,
    hemType: z.enum(['closed', 'open', 'teardrop', 'rolled']),
    length: num,
    bendRadius: num.optional(),
    thickness: num.optional(),
    reliefWidth: num.optional(),
  }),
  z.object({
    ...solidBase,
    kind: z.literal('contourFlange'),
    edge: sheetEdge,
    profile: z
      .array(z.tuple([num, num]))
      .min(2)
      .max(1000),
    thickness: num.optional(),
    reliefWidth: num.optional(),
  }),
  z.object({
    ...solidBase,
    kind: z.literal('bend'),
    edge: sheetEdge,
    distanceFromEdge: num,
    angle: num.optional(),
    bendRadius: num.optional(),
    thickness: num.optional(),
    reliefWidth: num.optional(),
  }),
  z.object({
    ...solidBase,
    kind: z.literal('punch'),
    shape: z.enum(['circle', 'slot', 'rectangle']),
    position: z.tuple([num, num]),
    diameter: num,
    size: num.optional(),
    cornerRadius: num.optional(),
  }),
  z.object({ ...solidBase, kind: z.literal('unfold') }),
  z.object({
    ...solidBase,
    kind: z.literal('import'),
    format: z.enum(['step', 'iges', 'stl', 'obj', 'ply', '3mf']),
    sourceName: z.string().min(1).max(300),
    dataBase64: z
      .string()
      .max(44 * 1024 * 1024)
      .optional(),
    mesh: z
      .object({
        positionsBase64: z.string().max(16 * 1024 * 1024),
        indicesBase64: z.string().max(4 * 1024 * 1024),
        triangles: z.number().int().min(1).max(150_000),
      })
      .optional(),
    bodies: z
      .array(
        z.object({
          name: z.string().min(1).max(300),
          color: z.string().max(32).optional(),
          material: z.string().max(200).optional(),
          triangleStart: z.number().int().min(0),
          triangleCount: z.number().int().min(0),
        }),
      )
      .max(1000)
      .optional(),
    operation,
    unitScale: num.positive(),
    healed: z.boolean().optional(),
    stitchToleranceMm: num.min(0).max(10).optional(),
  }),
]);
