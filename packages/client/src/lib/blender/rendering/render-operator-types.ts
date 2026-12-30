import type { BlenderCompositorNode, BlenderRenderPass, BlenderViewLayer } from '../scene-types';
import type { CompositorEvaluation } from './compositor-catalogue';
import type { RenderPlan } from './render-plan-types';

export interface RenderOperatorOptions {
  name?: string;
  frame?: number;
  viewLayerId?: string;
  pass?: BlenderRenderPass;
  nodeId?: string;
  nodeType?: string;
  linkId?: string;
  fromNodeId?: string;
  fromSocket?: string;
  toNodeId?: string;
  toSocket?: string;
  jobId?: string;
  slotId?: string;
  objectId?: string;
  lightId?: string;
  collectionId?: string;
  amount?: number;
  /** Partial settings patch (deep-merged, then normalised). */
  settings?: Record<string, unknown>;
  viewLayer?: Partial<BlenderViewLayer>;
  node?: Partial<BlenderCompositorNode>;
  segments?: [number, number, number, number][];
  sceneName?: string;
  cameraName?: string;
  notes?: string;
}

export interface RenderOperatorResult {
  message: string;
  plan: RenderPlan;
  evaluation: Omit<CompositorEvaluation, 'buffer'> | null;
  svg: string | null;
  stamp: string | null;
}
