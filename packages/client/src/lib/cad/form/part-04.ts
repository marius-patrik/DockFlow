/** Part 4 of 4 — split from ../form.ts; entry re-exports all parts. */
import type { CadFormBody, CadFormFeature } from '../../cad-types';
import type { FormNet, Vec3 } from './part-01';
import {
  add,
  clampInt,
  dot,
  edgeKey,
  finite,
  length,
  scale,
  sub,
  subdivideFormNet,
} from './part-01';
import type { ResolvedForm } from './part-02';
import { analyzeForm, interpolateFormNet, normalizeFormBody, resolveFormNet } from './part-02';
import {
  expandFormSymmetry,
  formEdges,
  interpolateFormBody,
  segmentIntersectsTriangle,
  subdivideFormBody,
} from './part-03';

export function trianglesIntersect(first: Vec3[], second: Vec3[]): boolean {
  for (let i = 0; i < 3; i++) {
    if (segmentIntersectsTriangle(first[i] as Vec3, first[(i + 1) % 3] as Vec3, second))
      return true;
    if (segmentIntersectsTriangle(second[i] as Vec3, second[(i + 1) % 3] as Vec3, first))
      return true;
  }
  return false;
}

/**
 * Validation readout: closed/open, boundary/non-manifold edges,
 * star points (extraordinary valence), T-junctions (vertex lying
 * on a foreign edge), self-intersection pairs, Euler number.
 */
export function validateForm(body: CadFormBody) {
  const expanded = expandFormSymmetry(body);
  const edges = formEdges(expanded);
  const boundaryEdges = edges.filter((edge) => edge.boundary).length;
  const nonManifoldEdges = edges.filter((edge) => edge.faces.length > 2).length;
  const valence = new Map<number, number>();
  for (const edge of edges) {
    valence.set(edge.a, (valence.get(edge.a) ?? 0) + 1);
    valence.set(edge.b, (valence.get(edge.b) ?? 0) + 1);
  }
  const boundaryVertices = new Set(
    edges.filter((edge) => edge.boundary).flatMap((edge) => [edge.a, edge.b]),
  );
  const starPoints = [...valence.entries()]
    .filter(([vertex, degree]) => !boundaryVertices.has(vertex) && degree !== 4)
    .map(([vertex]) => vertex);
  let tJunctions = 0;
  expanded.vertices.forEach((vertex, index) => {
    for (const edge of edges) {
      if (edge.a === index || edge.b === index) continue;
      const a = expanded.vertices[edge.a] as Vec3;
      const b = expanded.vertices[edge.b] as Vec3;
      const ab = sub(b, a);
      const t = dot(sub(vertex, a), ab) / Math.max(1e-12, dot(ab, ab));
      if (t <= 1e-6 || t >= 1 - 1e-6) continue;
      const projected = add(a, scale(ab, t));
      if (length(sub(vertex, projected)) < 1e-6) tJunctions++;
    }
  });
  const triangles: Array<{ indices: number[]; points: Vec3[] }> = [];
  for (const face of expanded.faces) {
    for (let i = 1; i + 1 < face.length; i++) {
      const indices = [face[0] as number, face[i] as number, face[i + 1] as number];
      triangles.push({ indices, points: indices.map((v) => expanded.vertices[v] as Vec3) });
    }
  }
  let selfIntersections = 0;
  for (let i = 0; i < triangles.length; i++) {
    for (let j = i + 1; j < triangles.length; j++) {
      const first = triangles[i] as (typeof triangles)[number];
      const second = triangles[j] as (typeof triangles)[number];
      if (first.indices.some((v) => second.indices.includes(v))) continue;
      if (trianglesIntersect(first.points, second.points)) selfIntersections++;
    }
  }
  const warnings: string[] = [];
  if (nonManifoldEdges) warnings.push(`${nonManifoldEdges} non-manifold edges`);
  if (tJunctions) warnings.push(`${tJunctions} T-junctions on foreign edges`);
  if (selfIntersections) warnings.push(`${selfIntersections} self-intersecting face pairs`);
  return {
    vertices: expanded.vertices.length,
    faces: expanded.faces.length,
    edges: edges.length,
    closed: boundaryEdges === 0 && expanded.faces.length > 0,
    boundaryEdges,
    nonManifoldEdges,
    starPoints,
    tJunctions,
    selfIntersections,
    euler: expanded.vertices.length - edges.length + expanded.faces.length,
    warnings,
  };
}

export function resolveFormBody(feature: Record<string, unknown>) {
  const warnings: string[] = [];
  if (feature.kind !== 'form') warnings.push(`unknown form feature kind: ${String(feature.kind)}`);
  const { body, warnings: bodyWarnings } = normalizeFormBody(feature.body);
  warnings.push(...bodyWarnings);
  const finish: 'solid' | 'surface' = feature.finish === 'surface' ? 'surface' : 'solid';
  const thickenMm = Math.abs(finite(feature.thickenMm, 0));
  const validation = validateForm(body);
  if (finish === 'solid' && !validation.closed && !thickenMm) {
    warnings.push('open form finishes as a surface unless thickened');
  }
  return {
    finish,
    thickenMm,
    subdivision: clampInt(feature.subdivision, 1, 0, 4),
    displayMode: body.displayMode ?? 'smoothBox',
    symmetry: body.symmetry ?? null,
    validation,
    warnings,
  };
}

export function formBrowser(features: Array<Record<string, unknown>>) {
  return features
    .filter((feature) => feature.kind === 'form')
    .map((feature) => {
      const resolved = resolveFormBody(feature);
      return {
        id: String(feature.id ?? ''),
        name: String(feature.name ?? 'Form'),
        finish: resolved.finish as 'solid' | 'surface',
        closed: resolved.validation.closed,
        faces: resolved.validation.faces,
        suppressed: Boolean(feature.suppressed),
      };
    });
}

// --- Net/body dispatch -------------------------------------------------------
// The net model (FormNet, creases as "a-b" strings) and the body model
// (CadFormBody, creases as index pairs plus symmetry/displayMode) share
// operation names; dispatch on the shape so both call sites keep working.

export function isFormBody(input: FormNet | CadFormBody): input is CadFormBody {
  return (
    'symmetry' in input ||
    'displayMode' in input ||
    (Array.isArray(input.creases) && input.creases.some((crease) => Array.isArray(crease)))
  );
}

export function subdivideForm(net: FormNet): FormNet;
export function subdivideForm(body: CadFormBody, levels?: number): CadFormBody;
export function subdivideForm(input: FormNet | CadFormBody, levels = 1): FormNet | CadFormBody {
  return isFormBody(input) ? subdivideFormBody(input, levels) : subdivideFormNet(input);
}

export function interpolateForm(net: FormNet, levels?: number): FormNet;
export function interpolateForm(
  body: CadFormBody,
  levels?: number,
): ReturnType<typeof interpolateFormBody>;
export function interpolateForm(
  input: FormNet | CadFormBody,
  levels?: number,
): FormNet | ReturnType<typeof interpolateFormBody> {
  return isFormBody(input)
    ? interpolateFormBody(input, levels ?? 2)
    : interpolateFormNet(input, levels ?? 1);
}

export const netFromBody = (body: CadFormBody): FormNet => ({
  vertices: body.vertices,
  faces: body.faces,
  creases: (body.creases ?? []).map(([a, b]) => edgeKey(a, b)),
});

export const bodyFromNet = (net: FormNet): CadFormBody => ({
  vertices: net.vertices,
  faces: net.faces,
  creases: net.creases.map((key) => key.split('-').map(Number) as [number, number]),
  symmetry: null,
  displayMode: 'smoothBox',
});

/**
 * Resolve a form feature in both models: primitive-net features
 * (primitive/size/operations) resolve through the net engine,
 * body features (body/finish) through the body engine, and the
 * result carries both shapes so either consumer can read it.
 */
export function resolveForm(
  feature: Partial<CadFormFeature> & Record<string, unknown>,
): ResolvedForm {
  const hasBody =
    typeof feature.body === 'object' && feature.body !== null && !Array.isArray(feature.body);
  const hasNetInput =
    feature.primitive !== undefined ||
    feature.operations !== undefined ||
    feature.size !== undefined ||
    feature.segments !== undefined ||
    feature.origin !== undefined ||
    feature.selectionMode !== undefined;
  if (hasBody && !hasNetInput) {
    const resolved = resolveFormBody(feature);
    const { body } = normalizeFormBody(feature.body);
    const net = netFromBody(expandFormSymmetry(body));
    const smooth = interpolateFormNet(net, 1);
    return {
      primitive: 'box',
      displayMode: resolved.displayMode,
      selectionMode: 'vertex',
      net,
      smooth: { vertexCount: smooth.vertices.length, faceCount: smooth.faces.length },
      analysis: analyzeForm(net),
      state: {
        symmetry:
          body.symmetry?.kind === 'mirror' ? { plane: body.symmetry.plane, offset: 0 } : null,
        thicken: resolved.thickenMm ? { thickness: resolved.thickenMm, direction: 'both' } : null,
        convert: resolved.finish as 'solid' | 'surface',
      },
      warnings: resolved.warnings,
      body,
      finish: resolved.finish as 'solid' | 'surface',
      thickenMm: resolved.thickenMm,
      subdivision: resolved.subdivision,
      symmetry: resolved.symmetry,
      validation: resolved.validation,
    };
  }
  const netResolved = resolveFormNet(feature);
  if (hasBody) {
    const resolved = resolveFormBody(feature);
    const { body } = normalizeFormBody(feature.body);
    return {
      ...netResolved,
      warnings: [...netResolved.warnings, ...resolved.warnings],
      body,
      finish: resolved.finish as 'solid' | 'surface',
      thickenMm: resolved.thickenMm,
      subdivision: resolved.subdivision,
      symmetry: resolved.symmetry,
      validation: resolved.validation,
    };
  }
  const body = bodyFromNet(netResolved.net);
  return {
    ...netResolved,
    body,
    finish: netResolved.state.convert ?? 'solid',
    thickenMm: netResolved.state.thicken?.thickness ?? 0,
    subdivision: 1,
    symmetry: null,
    validation: validateForm(body),
  };
}
