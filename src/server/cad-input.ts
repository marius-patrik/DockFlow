import { z } from 'zod';

/** CAD document input schemas (bounded, shared by every cad procedure). */
// 16 MB: imported base features carry source bytes / mesh binary
// (parity §1) inside the document; ordinary designs stay far below.
const MAX_DOCUMENT_BYTES = 16 * 1024 * 1024;

export const num = z.number().finite().min(-1e6).max(1e6);
const entityRole = z.enum(['normal', 'construction', 'centreline', 'reference']).optional();
export const entityInput = z.discriminatedUnion('type', [
  z.object({ type: z.literal('line'), x1: num, y1: num, x2: num, y2: num, role: entityRole }),
  z.object({
    type: z.literal('arc'),
    x1: num,
    y1: num,
    xm: num,
    ym: num,
    x2: num,
    y2: num,
    role: entityRole,
  }),
  z.object({ type: z.literal('circle'), cx: num, cy: num, r: num.positive(), role: entityRole }),
]);
export const sketchHostInput = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('origin'), plane: z.enum(['XY', 'XZ', 'YZ']) }),
  z.object({ kind: z.literal('construction'), planeId: z.string().min(1).max(100) }),
  z.object({
    kind: z.literal('planar-face'),
    face: z.enum(['top', 'bottom']),
    offset: num,
  }),
  z.object({
    kind: z.literal('tangent-cylinder'),
    centre: z.tuple([num, num]),
    radius: num.positive(),
    angleDeg: num,
  }),
]);
export const pointRefInput = z.object({
  entity: z.number().int().min(0).max(9999),
  point: z.enum(['start', 'end', 'mid', 'center']),
});
const entityIndex = z.number().int().min(0).max(9999);
const constraintId = z.string().min(1).max(100);
const driven = z.boolean().optional();
export const constraintInput = z.discriminatedUnion('kind', [
  z.object({ id: constraintId, kind: z.literal('coincident'), a: pointRefInput, b: pointRefInput }),
  z.object({
    id: constraintId,
    kind: z.literal('pointOnObject'),
    point: pointRefInput,
    entity: entityIndex,
  }),
  z.object({ id: constraintId, kind: z.literal('collinear'), a: entityIndex, b: entityIndex }),
  z.object({ id: constraintId, kind: z.literal('concentric'), a: entityIndex, b: entityIndex }),
  z.object({
    id: constraintId,
    kind: z.literal('midpoint'),
    point: pointRefInput,
    entity: entityIndex,
  }),
  z.object({ id: constraintId, kind: z.literal('tangent'), a: entityIndex, b: entityIndex }),
  z.object({ id: constraintId, kind: z.literal('equal'), a: entityIndex, b: entityIndex }),
  z.object({ id: constraintId, kind: z.literal('parallel'), a: entityIndex, b: entityIndex }),
  z.object({ id: constraintId, kind: z.literal('perpendicular'), a: entityIndex, b: entityIndex }),
  z.object({ id: constraintId, kind: z.literal('horizontal'), entity: entityIndex }),
  z.object({ id: constraintId, kind: z.literal('vertical'), entity: entityIndex }),
  z.object({ id: constraintId, kind: z.literal('fix'), point: pointRefInput, x: num, y: num }),
  z.object({
    id: constraintId,
    kind: z.literal('symmetry'),
    a: pointRefInput,
    b: pointRefInput,
    axis: entityIndex,
  }),
  z.object({
    id: constraintId,
    kind: z.literal('distance'),
    a: pointRefInput,
    b: pointRefInput,
    value: num,
    driven,
  }),
  z.object({
    id: constraintId,
    kind: z.literal('distanceX'),
    a: pointRefInput,
    b: pointRefInput,
    value: num,
    driven,
  }),
  z.object({
    id: constraintId,
    kind: z.literal('distanceY'),
    a: pointRefInput,
    b: pointRefInput,
    value: num,
    driven,
  }),
  z.object({
    id: constraintId,
    kind: z.literal('length'),
    entity: entityIndex,
    value: num,
    driven,
  }),
  z.object({
    id: constraintId,
    kind: z.literal('radius'),
    entity: entityIndex,
    value: num,
    driven,
  }),
  z.object({
    id: constraintId,
    kind: z.literal('diameter'),
    entity: entityIndex,
    value: num,
    driven,
  }),
  z.object({
    id: constraintId,
    kind: z.literal('angle'),
    a: entityIndex,
    b: entityIndex,
    value: num,
    driven,
  }),
  z.object({
    id: constraintId,
    kind: z.literal('pointLineDistance'),
    point: pointRefInput,
    entity: entityIndex,
    value: num,
    driven,
  }),
]);
const featureId = z.string().min(1).max(100);
const featureName = z.string().trim().min(1).max(200);
const operation = z.enum(['new', 'join', 'cut', 'intersect']);
const edgeSelector = z.enum(['all', 'vertical', 'horizontal']);
const vec3 = z.tuple([num, num, num]);
const solidBase = {
  id: featureId,
  name: featureName,
  componentId: featureId.optional(),
  suppressed: z.boolean().optional(),
  expressions: z.record(z.string().max(50), z.string().max(500)).optional(),
};
const sheetEdge = z.enum(['north', 'south', 'east', 'west']);
export const threadSpecInput = z.object({
  standard: z.enum(['iso-metric', 'unc', 'unf', 'bsp', 'npt']),
  size: z.string().min(1).max(30),
  class: z.string().min(1).max(10).optional(),
  handedness: z.enum(['right', 'left']).optional(),
  modelled: z.boolean().optional(),
});
const featureInput = z.discriminatedUnion('kind', [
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
    mode: z.enum(['offset', 'angle', 'three-points', 'midplane']),
    basePlane: z.enum(['XY', 'XZ', 'YZ']),
    offset: num,
    offset2: num.optional(),
    angle: num.optional(),
    rotationAxis: z.enum(['x', 'y', 'z']).optional(),
    points: z.tuple([vec3, vec3, vec3]).optional(),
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
    sketchId: featureId.optional(),
    z: num.optional(),
    edgeCondition: z.enum(['free', 'tangent', 'curvature', 'g0', 'g1', 'g2']).optional(),
    guidePoints: z.array(vec3).max(512).optional(),
    boundary: z.array(vec3).max(4096).optional(),
    edgeConditions: z
      .array(z.enum(['free', 'tangent', 'curvature', 'g0', 'g1', 'g2']))
      .max(4096)
      .optional(),
    guides: z.array(z.array(vec3).max(4096)).max(64).optional(),
    operation,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('ruledSurface'),
    sections: z.array(z.object({ sketchId: featureId, z: num, scale: num.optional() })).length(2),
    directionType: z.enum(['normal', 'tangent', 'sweep']).optional(),
    operation,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('trimSurface'),
    plane: z.enum(['XY', 'XZ', 'YZ']),
    offset: num,
    keep: z.enum(['positive', 'negative', 'both']).optional(),
  }),
  z.object({
    ...solidBase,
    kind: z.literal('extendSurface'),
    distance: num,
    extensionType: z.enum(['natural', 'linear']).optional(),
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
    primitive: z
      .enum(['box', 'cylinder', 'sphere', 'torus', 'quadball', 'plane', 'pipe'])
      .optional(),
    size: vec3.optional(),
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
    operation,
    boundary: z.array(vec3).max(1000).optional(),
    edgeConditions: z
      .array(z.enum(['g0', 'g1', 'g2']))
      .max(1000)
      .optional(),
    guides: z.array(z.array(vec3).max(1000)).max(16).optional(),
    guidePoints: z.array(vec3).max(64).optional(),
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
    kind: z.literal('ruledSurface'),
    edgeA: z.array(vec3).min(2).max(1000),
    edgeB: z.array(vec3).min(2).max(1000),
    directionType: z.enum(['normal', 'tangent', 'sweep']).optional(),
    direction: vec3.optional(),
    distance: num.optional(),
    tangentShift: num.optional(),
    operation,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('trimSurface'),
    tool: z.enum(['curve', 'sketch', 'face', 'plane']),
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
    kind: z.literal('untrimSurface'),
    targetFeatureId: featureId,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('extendSurface'),
    edge: z.enum(['north', 'south', 'east', 'west']).optional(),
    edgePoints: z.array(vec3).max(1000).optional(),
    distance: num.optional(),
    toPoint: vec3.optional(),
    extensionType: z.enum(['natural', 'linear']).optional(),
    direction: vec3.optional(),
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
    kind: z.literal('form'),
    body: z.object({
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
    }),
    finish: z.enum(['solid', 'surface']).optional(),
    thickenMm: num.optional(),
    thickenDirection: z.enum(['inside', 'outside', 'both']).optional(),
    subdivision: num.optional(),
    operation,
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
const transformInput = z.object({ translation: vec3, rotation: vec3 });

const simulationSelectorInput = z.object({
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

const generativeLoadInput = z.object({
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
const generativeConstraintInput = z.object({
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

const camBoundsInput = z.object({ min: vec3, max: vec3 });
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
const camOperationParams = {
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
const camOperationKind = z.enum([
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

const drawingText = z.string().max(2000);
const drawingRecord = z.record(z.string().max(100), drawingText);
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

const vec3Input = z.tuple([num, num, num]);
export const renderSceneInput = z.object({
  id: featureId,
  name: featureName,
  environmentId: z.enum([
    'studio',
    'outdoor',
    'workshop',
    'sunset',
    'dark-room',
    'white-room',
    'custom',
  ]),
  customEnvironmentImage: z.string().max(2_000_000).optional(),
  customEnvironmentName: z.string().max(200).optional(),
  environmentRotation: num.min(-360).max(360),
  exposure: num.min(0.05).max(8),
  backgroundVisible: z.boolean(),
  ground: z.object({
    enabled: z.boolean(),
    shadowCatcher: z.boolean(),
    reflections: z.boolean(),
    offsetMm: num.min(0).max(10000),
  }),
  camera: z.object({
    azimuthDeg: num.min(-720).max(720),
    elevationDeg: num.min(-89).max(89),
    distanceScale: num.min(1.05).max(30),
    focalLengthMm: num.min(8).max(400),
    focusScale: num.min(0.1).max(10),
    aperture: num.min(0.7).max(64),
  }),
  resolution: z.object({
    preset: z.string().max(50),
    width: z.number().int().min(16).max(4096),
    height: z.number().int().min(16).max(4096),
  }),
  transparentBackground: z.boolean(),
  samples: z.number().int().min(1).max(3),
});
export const renderGalleryInput = z.object({
  id: featureId,
  name: featureName,
  sceneName: z.string().max(200),
  width: z.number().int().min(1).max(4096),
  height: z.number().int().min(1).max(4096),
  createdAt: z.string().max(50),
  dataUrl: z.string().max(1_500_000).optional(),
});
const animationCameraInput = z.object({
  azimuthDeg: num.min(-720).max(720),
  elevationDeg: num.min(-89).max(89),
  distanceScale: num.min(1.05).max(30),
});
export const storyboardInput = z.object({
  id: featureId,
  name: featureName,
  kind: z.enum(['assembly', 'exploded', 'presentation']),
  durationSec: num.min(0.1).max(600),
  fps: z.number().int().min(1).max(60),
  trailLines: z.boolean(),
  actions: z
    .array(
      z.object({
        id: featureId,
        name: featureName,
        kind: z.enum(['transform', 'explode', 'camera', 'visibility', 'joint']),
        startSec: num.min(0).max(600),
        durationSec: num.min(0).max(600),
        easing: z.enum(['linear', 'ease-in', 'ease-out', 'ease-in-out', 'smooth']),
        targetId: featureId.optional(),
        fromTranslation: vec3Input.optional(),
        toTranslation: vec3Input.optional(),
        fromRotation: vec3Input.optional(),
        toRotation: vec3Input.optional(),
        fromFactor: num.min(-2).max(5).optional(),
        toFactor: num.min(-2).max(5).optional(),
        fromOpacity: num.min(0).max(1).optional(),
        toOpacity: num.min(0).max(1).optional(),
        jointId: featureId.optional(),
        fromJointValues: vec3Input.optional(),
        toJointValues: vec3Input.optional(),
        fromCamera: animationCameraInput.optional(),
        toCamera: animationCameraInput.optional(),
      }),
    )
    .max(500),
});

export const electronicsLinkInput = z.object({
  id: featureId,
  name: featureName,
  source: z.enum(['sketch', 'body-face', 'kicad-board', 'step', 'idf']),
  outline: z
    .array(z.tuple([num, num]))
    .min(3)
    .max(2000),
  thicknessMm: num.min(0.2).max(10),
  components: z
    .array(
      z.object({
        reference: z.string().min(1).max(60),
        value: z.string().max(200),
        libId: z.string().max(300),
        x: num,
        y: num,
        angleDeg: num.min(-720).max(720),
        side: z.enum(['top', 'bottom']),
        widthMm: num.min(0.05).max(1000),
        heightMm: num.min(0.05).max(1000),
        bodyHeightMm: num.min(0).max(500),
        powerW: num.min(0).max(10000).optional(),
      }),
    )
    .max(5000),
  keepOuts: z
    .array(
      z.object({
        id: featureId,
        name: featureName,
        kind: z.enum(['rect', 'circle']),
        x: num,
        y: num,
        widthMm: num.min(0.1).max(10000),
        heightMm: num.min(0.1).max(10000),
        clearanceHeightMm: num.min(0).max(1000),
        side: z.enum(['top', 'bottom', 'both']),
      }),
    )
    .max(500),
  placement: z.object({ origin: vec3Input, rotationDeg: num.min(-720).max(720) }),
  enclosureClearanceMm: num.min(0).max(50),
  syncedHash: z.string().max(64).optional(),
  linkedAt: z.string().max(50).optional(),
});
const cadWorkspaceInput = z.enum([
  'design',
  'sketch',
  'solid',
  'surface',
  'form',
  'sheet-metal',
  'assemble',
  'inspect',
  'electronics',
]);
export const customisationInput = z.object({
  toolbarPins: z.partialRecord(cadWorkspaceInput, z.array(z.string().max(100)).max(64)),
  shortcutBar: z.array(z.string().max(100)).max(64),
  markingMenus: z.record(z.string().max(40), z.array(z.string().max(100)).max(64)),
  mousePreset: z.enum(['fusion', 'solidworks', 'inventor', 'tinkercad']),
  preferences: z.object({
    units: z.enum(['mm', 'cm', 'm', 'in', 'ft']),
    precision: z.number().int().min(0).max(6),
    graphicsQuality: z.enum(['low', 'medium', 'high']),
    autosaveIntervalSec: num.min(0).max(86400),
    defaultMaterialId: z.string().max(100),
    defaultAppearanceId: z.string().max(100),
    threadStandard: z.enum(['iso-metric', 'ansi-unified', 'bspt']),
    sketchInference: z.boolean(),
    sketchSnapping: z.boolean(),
    snapIncrementMm: num.min(0.001).max(1000),
    angleSnapDeg: num.min(0.1).max(90),
    viewportBackground: z.string().max(40),
    viewportEdgeColour: z.string().max(40),
  }),
  addIns: z
    .array(
      z.object({
        id: z.string().min(1).max(80),
        name: featureName,
        version: z.string().max(40),
        description: z.string().max(500),
        enabled: z.boolean(),
        commands: z
          .array(
            z.object({
              id: z.string().min(1).max(100),
              label: z.string().max(120),
              workspace: cadWorkspaceInput,
            }),
          )
          .max(64),
      }),
    )
    .max(50),
  macro: z
    .array(
      z.object({
        commandId: z.string().max(100),
        script: z.string().max(500),
        at: z.string().max(50),
      }),
    )
    .max(1000),
  macroRecording: z.boolean(),
});

export const accessibilityInput = z.object({
  prefs: z.object({
    announce: z.boolean(),
    highContrastViewport: z.boolean(),
    colourMap: z.enum(['viridis', 'cividis', 'monochrome']),
    motion: z.enum(['system', 'reduced', 'full']),
    largeTargets: z.boolean(),
    textScale: num.min(1).max(1.5),
  }),
  designAltText: z.string().max(1000),
  componentAltText: z.record(z.string().max(100), z.string().max(500)),
  renderAltText: z.record(z.string().max(100), z.string().max(500)),
});

export const documentMetaInput = z.object({
  partNumber: z.string().max(100),
  description: z.string().max(2000),
  project: z.string().max(120),
  folder: z.string().max(200),
  projectArchived: z.boolean(),
  pinned: z.boolean(),
  trashedAt: z.string().max(64).optional(),
  hiddenFromRecent: z.boolean(),
  readOnly: z.boolean(),
  directModelling: z.boolean(),
  templateId: z.string().max(60).optional(),
  lastOpenedAt: z.string().max(64).optional(),
  settings: z.object({
    displayUnit: z.enum(['mm', 'cm', 'm', 'in', 'ft']),
    fractionalInches: z.boolean(),
    precision: z.number().int().min(0).max(6),
    orientation: z.enum(['z-up', 'y-up']),
    standard: z.enum(['iso', 'asme']),
  }),
  customProperties: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(80),
        kind: z.enum(['text', 'number', 'date', 'yes-no']),
        value: z.string().max(500),
      }),
    )
    .max(50),
  autosave: z.object({
    enabled: z.boolean(),
    intervalMinutes: z.number().int().min(1).max(120),
  }),
});

const poseInput = z.object({
  direction: vec3,
  up: vec3,
  target: vec3,
  distance: num.positive(),
});
export const viewportInput = z.object({
  pose: poseInput,
  homePose: poseInput,
  namedViews: z
    .array(
      z.object({
        id: z.string().min(1).max(100),
        name: z.string().max(120),
        pose: poseInput,
        workspace: z.enum(['design', 'render', 'animation']),
      }),
    )
    .max(100),
  cameraMode: z.enum(['perspective', 'orthographic']),
  focalLength: num.min(10).max(300),
  orbitMode: z.enum(['free', 'turntable', 'constrained']),
  displayStyle: z.enum(['shaded', 'shaded-edges', 'wireframe', 'wireframe-hidden']),
  hiddenLineQuality: z.enum(['low', 'medium', 'high']),
  background: z.string().max(16),
  backgroundGradient: z.boolean(),
  gridVisible: z.boolean(),
  gridSpacing: num.positive(),
  originVisible: z.boolean(),
  groundVisible: z.boolean(),
  shadowsVisible: z.boolean(),
  componentColourCycling: z.boolean(),
  bodyOpacity: num.min(0.05).max(1),
  sectionEnabled: z.boolean(),
  sectionAxis: z.enum(['x', 'y', 'z']),
  sectionOffset: num,
  sectionFlipped: z.boolean(),
  sectionCapColour: z.string().max(16),
  hiddenIds: z.array(z.string().max(200)).max(1000),
  selectionFilter: z.enum([
    'bodies',
    'faces',
    'edges',
    'vertices',
    'sketches',
    'components',
    'joints',
  ]),
  selectionSets: z
    .array(
      z.object({
        id: z.string().min(1).max(100),
        name: z.string().max(120),
        memberIds: z.array(z.string().max(200)).max(1000),
      }),
    )
    .max(100),
  treeFilter: z.string().max(200),
  treeCollapsedIds: z.array(z.string().max(200)).max(1000),
});

export const designInput = z
  .object({
    componentDefinitions: z
      .array(
        z.object({
          id: featureId,
          name: featureName,
          origin: transformInput.optional(),
          features: z.array(featureInput).max(1000).optional(),
          externalDesignId: z.number().int().positive().optional(),
          deriveFeatureIds: z.array(featureId).max(1000).optional(),
        }),
      )
      .max(200)
      .optional(),
    components: z
      .array(
        z.object({
          id: featureId,
          name: featureName,
          definitionId: featureId,
          parentId: featureId.optional(),
          transform: transformInput,
          grounded: z.boolean().optional(),
          suppressed: z.boolean().optional(),
          phantom: z.boolean().optional(),
        }),
      )
      .max(200)
      .optional(),
    bodies: z
      .array(
        z.object({
          id: featureId,
          name: featureName,
          componentId: featureId.optional(),
          materialId: featureId.optional(),
          appearanceId: featureId.optional(),
          visible: z.boolean().optional(),
          featureIds: z.array(featureId).max(1000).optional(),
        }),
      )
      .max(1000)
      .optional(),
    rigidGroups: z
      .array(
        z.object({
          id: featureId,
          name: featureName,
          instanceIds: z.array(featureId).min(2).max(200),
        }),
      )
      .max(200)
      .optional(),
    activeComponentId: featureId.optional(),
    joints: z
      .array(
        z.object({
          id: featureId,
          name: featureName,
          type: z.enum([
            'rigid',
            'revolute',
            'slider',
            'cylindrical',
            'pin-slot',
            'planar',
            'ball',
          ]),
          parentInstanceId: featureId,
          childInstanceId: featureId,
          origin: vec3,
          axis: vec3,
          slotDirection: vec3.optional(),
          offset: transformInput,
          values: vec3,
          limits: z
            .array(
              z.object({
                min: num.optional(),
                max: num.optional(),
                rest: num.optional(),
              }),
            )
            .max(3)
            .optional(),
          stiffness: num.min(0).optional(),
          damping: num.min(0).optional(),
          suppressed: z.boolean().optional(),
        }),
      )
      .max(500)
      .optional(),
    motionLinks: z
      .array(
        z.object({
          id: featureId,
          driverJointId: featureId,
          drivenJointId: featureId,
          ratio: num,
          offset: num.optional(),
        }),
      )
      .max(200)
      .optional(),
    version: z.literal(1),
    units: z.literal('mm'),
    documentMeta: documentMetaInput.optional(),
    versionInfo: z
      .object({
        designId: z.number().int().positive(),
        version: z.number().int().positive(),
        branch: z.string().max(80),
        authorId: z.string().max(120),
        authorName: z.string().max(120),
        comment: z.string().max(500),
        milestone: z.boolean(),
        source: z.enum(['save', 'manual', 'restore', 'branch', 'merge']),
        createdAt: z.string().max(64),
        contentHash: z.string().max(64),
      })
      .optional(),
    versioning: z
      .object({
        branchName: z.string().trim().min(1).max(80),
        branchedFrom: z
          .object({
            designId: z.number().int().positive(),
            version: z.number().int().positive(),
            branch: z.string().max(80),
          })
          .optional(),
        referencePins: z.record(
          z.string().max(120),
          z.object({
            designId: z.number().int().positive(),
            version: z.number().int().positive(),
          }),
        ),
      })
      .optional(),
    sheetMetalRule: z
      .object({
        name: z.string().trim().min(1).max(200),
        material: z.string().trim().min(1).max(200),
        thickness: num.positive(),
        bendRadius: num.positive(),
        kFactor: num.min(0).max(1),
        reliefShape: z.enum(['rectangular', 'round', 'tear']),
        reliefWidth: num.min(0),
        reliefDepth: num.min(0),
        density: num.positive(),
      })
      .optional(),
    parameters: z
      .array(
        z.object({
          name: z
            .string()
            .regex(/^[A-Za-z_][A-Za-z0-9_]*$/, 'parameter name must be an identifier')
            .max(100),
          value: num,
          expression: z.string().max(500).optional(),
          comment: z.string().max(500).optional(),
          unit: z.enum(['mm', 'cm', 'm', 'in', 'deg', 'unitless']).optional(),
          favourite: z.boolean().optional(),
        }),
      )
      .max(1000)
      .optional(),
    timelineMarker: z.number().int().min(0).max(1000).optional(),
    featureGroups: z
      .array(
        z.object({
          id: featureId,
          name: featureName,
          featureIds: z.array(featureId).max(1000),
          collapsed: z.boolean().optional(),
        }),
      )
      .max(200)
      .optional(),
    configurations: z
      .array(
        z.object({
          id: featureId,
          name: featureName,
          partNumber: z.string().trim().max(100).optional(),
          parameterValues: z.record(z.string().max(100), num).optional(),
          suppressedFeatureIds: z.array(featureId).max(1000).optional(),
          componentChoices: z.record(featureId, featureId).optional(),
          materialId: featureId.optional(),
          appearanceId: featureId.optional(),
        }),
      )
      .max(200)
      .optional(),
    activeConfigurationId: featureId.optional(),
    customMaterials: z
      .array(
        z.object({
          id: featureId,
          name: featureName,
          category: z.string().trim().min(1).max(100),
          density: num.positive(),
          yieldStrength: num.min(0),
          ultimateStrength: num.min(0),
          youngsModulus: num.positive(),
          poissonRatio: num.min(0).max(0.5),
          thermalConductivity: num.min(0),
          thermalExpansion: num,
          specificHeat: num.positive().optional(),
          appearanceId: featureId.optional(),
          custom: z.boolean().optional(),
        }),
      )
      .max(200)
      .optional(),
    customAppearances: z
      .array(
        z.object({
          id: featureId,
          name: featureName,
          category: z.string().trim().min(1).max(100),
          color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
          roughness: num.min(0).max(1),
          metalness: num.min(0).max(1),
          reflectivity: num.min(0).max(1),
          opacity: num.min(0).max(1).optional(),
          texture: z
            .object({
              image: z.string().min(1).max(2_000_000),
              scale: num.positive(),
              rotation: num,
              bumpScale: num.min(0).max(2).optional(),
            })
            .optional(),
          custom: z.boolean().optional(),
        }),
      )
      .max(200)
      .optional(),
    bodyMaterialId: featureId.optional(),
    componentMaterialIds: z.record(featureId, featureId).optional(),
    bodyAppearanceId: featureId.optional(),
    faceAppearanceIds: z.record(z.string().max(20), featureId).optional(),
    appearanceFollowsMaterial: z.boolean().optional(),
    decals: z
      .array(
        z.object({
          id: featureId,
          name: featureName,
          image: z.string().min(1).max(2_000_000),
          faceIndex: z.number().int().min(0).max(10_000_000).optional(),
          position: z.tuple([num, num, num]),
          normal: z.tuple([num, num, num]),
          scale: num.positive(),
          rotation: num,
          opacity: num.min(0).max(1),
          chainFaces: z.boolean().optional(),
        }),
      )
      .max(100)
      .optional(),
    canvases: z
      .array(
        z.object({
          id: featureId,
          name: featureName,
          image: z.string().min(1).max(2_000_000),
          plane: z.enum(['XY', 'XZ', 'YZ']),
          origin: z.tuple([num, num, num]),
          width: num.positive(),
          opacity: num.min(0).max(1),
          visible: z.boolean().optional(),
          calibration: z.object({ from: num, to: num, distanceMm: num.positive() }).optional(),
        }),
      )
      .max(50)
      .optional(),
    simulationStudies: z.array(simulationStudyInput).max(100).optional(),
    generativeStudies: z.array(generativeStudyInput).max(100).optional(),
    camSetups: z.array(camSetupInput).max(50).optional(),
    camTools: z.array(camToolInput).max(500).optional(),
    camOperationTemplates: z.array(camTemplateInput).max(200).optional(),
    drawings: z.array(drawingInput).max(50).optional(),
    renderScenes: z.array(renderSceneInput).max(50).optional(),
    renderGallery: z.array(renderGalleryInput).max(24).optional(),
    storyboards: z.array(storyboardInput).max(50).optional(),
    electronicsLinks: z.array(electronicsLinkInput).max(50).optional(),
    customisation: customisationInput.optional(),
    accessibility: accessibilityInput.optional(),
    viewport: viewportInput.optional(),
    modelParameterNames: z.record(z.string().max(200), z.string().trim().max(100)).optional(),
    features: z.array(featureInput).max(1000),
  })
  .refine((doc) => Buffer.byteLength(JSON.stringify(doc), 'utf8') <= MAX_DOCUMENT_BYTES, {
    message: 'CAD document exceeds 16 MB',
  });
