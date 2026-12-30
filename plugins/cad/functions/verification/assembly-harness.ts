import type { CadDesign } from '../../cad-types';
import { clampJointValues } from '../clamp-joint-values';
import { evaluateAssembly } from '../evaluate-assembly';
import { booleanCheck } from './boolean-check';
import { box } from './box';
import { boxOverlapVolume } from './box-overlap-volume';
import { numericCheck } from './numeric-check';
import type { CadVerificationCheck } from './verification-fixtures';

export function assemblyHarness(): CadVerificationCheck[] {
  const joint = {
    id: 'j1',
    name: 'Hinge',
    type: 'revolute' as const,
    parentInstanceId: 'base',
    childInstanceId: 'lid',
    origin: [0, 0, 0] as [number, number, number],
    axis: [0, 1, 0] as [number, number, number],
    offset: {
      translation: [0, 0, 0] as [number, number, number],
      rotation: [0, 0, 0] as [number, number, number],
    },
    values: [120, 0, 0] as [number, number, number],
    limits: [{ min: -45, max: 90, rest: 0 }],
  };
  const clampedHigh = clampJointValues(joint);
  const clampedLow = clampJointValues({ ...joint, values: [-90, 0, 0] });
  const design: CadDesign = {
    version: 1,
    units: 'mm',
    features: [],
    componentDefinitions: [
      { id: 'plate', name: 'Plate', features: [box('p', [40, 20, 4], [0, 0, 2])] },
    ],
    components: [
      {
        id: 'base',
        name: 'Base',
        definitionId: 'plate',
        grounded: true,
        transform: { translation: [0, 0, 0], rotation: [0, 0, 0] },
      },
      {
        id: 'lid',
        name: 'Lid',
        definitionId: 'plate',
        transform: { translation: [0, 0, 4], rotation: [0, 0, 0] },
      },
      {
        id: 'driven',
        name: 'Driven',
        definitionId: 'plate',
        transform: { translation: [50, 0, 0], rotation: [0, 0, 0] },
      },
    ],
    joints: [
      { ...joint, values: [30, 0, 0] },
      {
        ...joint,
        id: 'j2',
        name: 'Driven hinge',
        childInstanceId: 'driven',
        values: [0, 0, 0],
        limits: [{ min: -180, max: 180, rest: 0 }],
      },
    ],
    motionLinks: [{ id: 'link', driverJointId: 'j1', drivenJointId: 'j2', ratio: -2, offset: 10 }],
  };
  const evaluation = evaluateAssembly(design);
  const driven = evaluation.joints.find((state) => state.joint.id === 'j2');
  const overlap = boxOverlapVolume(
    { min: [-20, -10, 0], max: [20, 10, 4] },
    { min: [0, -10, 2], max: [40, 10, 6] },
  );
  return [
    booleanCheck({
      id: 'assembly.joint-limits',
      harness: 'assembly',
      label: 'Revolute joint clamps to its range at both ends',
      pass:
        clampedHigh.values[0] === 90 &&
        clampedHigh.clamped &&
        clampedLow.values[0] === -45 &&
        clampedLow.clamped,
      expected: '120°→90°, −90°→−45° (range −45…90)',
      actual: `120°→${clampedHigh.values[0]}°, −90°→${clampedLow.values[0]}°`,
      detail: 'joint limit clamping, exact',
    }),
    numericCheck({
      id: 'assembly.motion-link',
      harness: 'assembly',
      label: 'Motion link drives driven joint by ratio + offset',
      expected: -50,
      actual: driven?.values[0] ?? Number.NaN,
      relTol: 1e-9,
      detail: 'driver 30° × ratio −2 + offset 10° = −50°',
    }),
    numericCheck({
      id: 'assembly.interference-volume',
      harness: 'assembly',
      label: 'Interference volume of overlapping plates',
      expected: 20 * 20 * 2,
      actual: overlap,
      relTol: 1e-9,
      detail: 'analytic overlap 20×20×2 mm; kernel compound check in cad-smoke',
    }),
  ];
}
