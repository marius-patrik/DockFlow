import type {
  AdditiveMachine,
  AdditiveShape,
  OrientationCandidate,
  Vec3,
} from './additive-catalogue';
import { rotate } from './rotate';
import { shapeSamples } from './shape-samples';

export function additiveOrientationCandidates(input: {
  machine: AdditiveMachine;
  shape: AdditiveShape;
  supportAngleDeg?: number | undefined;
}): OrientationCandidate[] {
  const samples = shapeSamples(input.shape);
  const centre: Vec3 = [
    input.shape.sizeMm[0] / 2,
    input.shape.sizeMm[1] / 2,
    input.shape.sizeMm[2] / 2,
  ];
  const supportCos = Math.cos(((input.supportAngleDeg ?? 45) * Math.PI) / 180);
  const definitions: Array<[string, string, number, number]> = [
    ['as-modelled', 'As modelled (Z up)', 0, 0],
    ['flip-x', 'Flipped (top down)', 180, 0],
    ['side-x', 'On side (X up)', 90, 0],
    ['side-y', 'On side (Y up)', 0, 90],
    ['tilt-30', 'Tilted 30°', 30, 0],
    ['tilt-45', 'Tilted 45°', 45, 45],
  ];
  const totalAreaApprox =
    2 *
    (input.shape.sizeMm[0] * input.shape.sizeMm[1] +
      input.shape.sizeMm[0] * input.shape.sizeMm[2] +
      input.shape.sizeMm[1] * input.shape.sizeMm[2]);
  const areaPerSample = totalAreaApprox / Math.max(samples.length, 1);
  return definitions
    .map(([id, label, rx, ry]) => {
      const rotated = samples.map((sample) => ({
        p: rotate(
          [sample.p[0] - centre[0], sample.p[1] - centre[1], sample.p[2] - centre[2]],
          rx,
          ry,
        ),
        n: rotate(sample.n, rx, ry),
      }));
      // Bounds from the shape corners (surface samples miss poles).
      const corners: Vec3[] = [];
      for (const cx of [0, input.shape.sizeMm[0]])
        for (const cy of [0, input.shape.sizeMm[1]])
          for (const cz of [0, input.shape.sizeMm[2]])
            corners.push(rotate([cx - centre[0], cy - centre[1], cz - centre[2]], rx, ry));
      const min: Vec3 = [
        Math.min(...corners.map((c) => c[0])),
        Math.min(...corners.map((c) => c[1])),
        Math.min(...corners.map((c) => c[2])),
      ];
      const max: Vec3 = [
        Math.max(...corners.map((c) => c[0])),
        Math.max(...corners.map((c) => c[1])),
        Math.max(...corners.map((c) => c[2])),
      ];
      const size: Vec3 = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
      let supportArea = 0;
      let supportVolume = 0;
      if (input.machine.supportsRequired)
        for (const sample of rotated) {
          const heightAbovePlate = sample.p[2] - min[2];
          if (sample.n[2] < -supportCos && heightAbovePlate > 0.5) {
            supportArea += areaPerSample;
            supportVolume += areaPerSample * heightAbovePlate * 0.15;
          }
        }
      const fits =
        size[0] <= input.machine.buildVolumeMm[0] &&
        size[1] <= input.machine.buildVolumeMm[1] &&
        size[2] <= input.machine.buildVolumeMm[2];
      return {
        id,
        label,
        rotateXDeg: rx,
        rotateYDeg: ry,
        fitsBuildVolume: fits,
        buildHeightMm: size[2],
        footprintMm: [size[0], size[1]] as [number, number],
        supportAreaMm2: supportArea,
        supportVolumeMm3: supportVolume,
        // Lower is better: support material dominates, then height
        // (layer count / time), then footprint.
        score: (fits ? 0 : 1e9) + supportVolume * 2 + size[2] * 20 + size[0] * size[1] * 0.01,
      };
    })
    .sort((a, b) => a.score - b.score);
}
