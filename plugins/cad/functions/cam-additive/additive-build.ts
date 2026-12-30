import {
  ADDITIVE_MACHINES,
  type AdditiveBuildResult,
  type AdditiveShape,
  type Vec3,
} from './additive-catalogue';
import { additiveOrientationCandidates } from './additive-orientation-candidates';
import { clamp } from './clamp';
import { heightfieldModel } from './heightfield-model';
import { meshObjectXml } from './mesh-object-xml';
import { rotate } from './rotate';
import { shapeMesh } from './shape-mesh';
import { shapeSamples } from './shape-samples';
import { shapeVolumeMm3 } from './shape-volume-mm3';
import { xmlEscape } from './xml-escape';

export function additiveBuild(input: {
  machineId: string;
  shape: AdditiveShape;
  materialId?: string | undefined;
  layerHeightMm?: number | undefined;
  orientationId?: string | undefined;
  supportAngleDeg?: number | undefined;
}): AdditiveBuildResult {
  const machine =
    ADDITIVE_MACHINES.find((entry) => entry.id === input.machineId) ?? ADDITIVE_MACHINES[0];
  const warnings: string[] = [];
  const candidates = additiveOrientationCandidates({
    machine,
    shape: input.shape,
    supportAngleDeg: input.supportAngleDeg,
  });
  const orientation =
    candidates.find((entry) => entry.id === input.orientationId) ?? candidates[0]!;
  if (!orientation.fitsBuildVolume)
    warnings.push(
      `part does not fit the ${machine.name} build volume in any candidate orientation`,
    );
  const layerHeight = clamp(
    input.layerHeightMm ?? machine.defaultLayerHeightMm,
    machine.layerHeightMm[0],
    machine.layerHeightMm[1],
  );
  const layerCount = Math.max(1, Math.ceil(orientation.buildHeightMm / layerHeight));
  const partVolume = shapeVolumeMm3(input.shape);
  const supportVolume = machine.supportsRequired ? orientation.supportVolumeMm3 : 0;

  // Slice summary: cross-section area per layer for the shape kind.
  const [sx, sy, sz] = input.shape.sizeMm;
  const layers: AdditiveBuildResult['layers'] = [];
  const layerStride = Math.max(1, Math.floor(layerCount / 200));
  for (let layer = 0; layer < layerCount; layer += layerStride) {
    const z = (layer + 0.5) * layerHeight;
    const t = clamp(z / Math.max(orientation.buildHeightMm, 1e-6), 0, 1);
    let area = sx * sy;
    if (input.shape.kind === 'cylinder') area = Math.PI * (sx / 2) * (sy / 2);
    else if (input.shape.kind === 'sphere')
      area = Math.PI * (sx / 2) * (sy / 2) * (1 - (2 * t - 1) ** 2);
    else if (input.shape.kind === 'heightfield') {
      const model = heightfieldModel(input.shape);
      const steps = 24;
      let inside = 0;
      for (let j = 0; j < steps; j++)
        for (let i = 0; i < steps; i++)
          if (
            model.height(((i + 0.5) / steps) * sx, ((j + 0.5) / steps) * sy) >=
            z * (sz / Math.max(orientation.buildHeightMm, 1e-6))
          )
            inside++;
      area = (inside / (steps * steps)) * sx * sy;
    }
    layers.push({ zMm: z, contourCount: area > 0 ? 1 : 0, areaMm2: area });
  }

  // Support pillars under overhanging samples (grid-snapped, capped).
  const supportPillars: AdditiveBuildResult['supportPillars'] = [];
  if (machine.supportsRequired && supportVolume > 0) {
    const samples = shapeSamples(input.shape);
    const centre: Vec3 = [sx / 2, sy / 2, sz / 2];
    const supportCos = Math.cos(((input.supportAngleDeg ?? 45) * Math.PI) / 180);
    const rotated = samples.map((sample) => ({
      p: rotate(
        [sample.p[0] - centre[0], sample.p[1] - centre[1], sample.p[2] - centre[2]],
        orientation.rotateXDeg,
        orientation.rotateYDeg,
      ),
      n: rotate(sample.n, orientation.rotateXDeg, orientation.rotateYDeg),
    }));
    const minZ = Math.min(...rotated.map((s) => s.p[2]));
    const seen = new Set<string>();
    for (const sample of rotated) {
      if (sample.n[2] >= -supportCos || sample.p[2] - minZ <= 0.5) continue;
      const key = `${Math.round(sample.p[0] / 4)},${Math.round(sample.p[1] / 4)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      supportPillars.push({ x: sample.p[0], y: sample.p[1], heightMm: sample.p[2] - minZ });
      if (supportPillars.length >= 500) break;
    }
  }

  const material =
    machine.materials.find((entry) => entry.id === input.materialId) ?? machine.materials[0];
  const massGrams = ((partVolume + supportVolume) / 1000) * material.densityGPerCm3;
  const estimatedHours =
    (partVolume + supportVolume) / 1000 / machine.buildRateCm3PerHour +
    (machine.process === 'fff' ? 0 : layerCount * 0.004);

  const partMesh = shapeMesh(input.shape);
  const supportMesh = { vertices: [] as Vec3[], triangles: [] as Array<[number, number, number]> };
  for (const pillar of supportPillars.slice(0, 200)) {
    const half = 0.8;
    const base = supportMesh.vertices.length;
    const corners: Vec3[] = [
      [pillar.x - half, pillar.y - half, 0],
      [pillar.x + half, pillar.y - half, 0],
      [pillar.x + half, pillar.y + half, 0],
      [pillar.x - half, pillar.y + half, 0],
      [pillar.x - half, pillar.y - half, pillar.heightMm],
      [pillar.x + half, pillar.y - half, pillar.heightMm],
      [pillar.x + half, pillar.y + half, pillar.heightMm],
      [pillar.x - half, pillar.y + half, pillar.heightMm],
    ];
    supportMesh.vertices.push(...corners);
    const faces: Array<[number, number, number]> = [
      [0, 1, 2],
      [0, 2, 3],
      [4, 6, 5],
      [4, 7, 6],
      [0, 4, 5],
      [0, 5, 1],
      [1, 5, 6],
      [1, 6, 2],
      [2, 6, 7],
      [2, 7, 3],
      [3, 7, 4],
      [3, 4, 0],
    ];
    for (const face of faces)
      supportMesh.triangles.push([base + face[0], base + face[1], base + face[2]]);
  }
  const modelXml = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
<metadata name="Title">Dockflow additive build</metadata>
<metadata name="Machine">${xmlEscape(machine.name)}</metadata>
<metadata name="Material">${xmlEscape(material.name)}</metadata>
<metadata name="LayerHeight">${layerHeight}</metadata>
<resources>
${meshObjectXml(1, 'part', partMesh)}
${supportMesh.triangles.length > 0 ? meshObjectXml(2, 'supports', supportMesh) : ''}
</resources>
<build><item objectid="1"/>${supportMesh.triangles.length > 0 ? '<item objectid="2"/>' : ''}</build>
</model>`;
  const threeMfParts: Record<string, string> = {
    '[Content_Types].xml':
      '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>',
    '_rels/.rels':
      '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>',
    '3D/3dmodel.model': modelXml,
  };

  return {
    machine,
    orientation,
    candidates,
    layerHeightMm: layerHeight,
    layerCount,
    layers,
    supportPillars,
    partVolumeMm3: partVolume,
    supportVolumeMm3: supportVolume,
    materialId: material.id,
    massGrams,
    estimatedHours,
    warnings,
    threeMfParts,
  };
}
