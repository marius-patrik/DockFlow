export type StepValue =
  | { kind: 'string'; value: string }
  | { kind: 'number'; value: number }
  | { kind: 'enum'; value: string }
  | { kind: 'ref'; value: number }
  | { kind: 'list'; value: StepValue[] }
  | { kind: 'typed'; type: string; value: StepValue[] }
  | { kind: 'null' };

export interface StepEntity {
  id: number;
  type: string;
  args: StepValue[];
}

export const MAX_ENTITIES = 2_000_000;
export { exportStepMeshes } from './export-step-meshes';
export { parseStepModel } from './parse-step-model';
