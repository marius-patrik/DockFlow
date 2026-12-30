import type { CadCamResult, CadDesign, CadGenerativeOutcome } from '@dockflow/client/lib/cad-types';

export const MAX_STEP_BASE64 = 96 * 1024 * 1024;

/**
 * Solve every constrained sketch before the kernel sees it, so driving
 * dimensions drive the solid. A conflicting sketch is a named error
 * listing the offending constraints; redundant constraints solve fine.
 */
export interface PreparedDesign {
  document: CadDesign;
  warnings: string[];
  rolledBackFeatureIds: string[];
  /** Sketch features that solved with redundant constraints (§9 warning). */
  warningFeatureIds: Array<{ featureId: string; message: string }>;
}

/** Generative design jobs (§12): in-memory, per-account, cancellable. */
export interface GenerativeJob {
  id: string;
  userId: string;
  status: 'running' | 'done' | 'cancelled' | 'failed';
  done: number;
  total: number;
  outcomes: CadGenerativeOutcome[];
  error?: string | undefined;
  cancelRequested: boolean;
}

export const generativeJobs = new Map<string, GenerativeJob>();

/** CAM generation jobs (§13): in-memory, per-account, cancellable. */
export interface CamJob {
  id: string;
  userId: string;
  status: 'running' | 'done' | 'cancelled' | 'failed';
  done: number;
  total: number;
  result: CadCamResult | null;
  error?: string | undefined;
  cancelRequested: boolean;
}

export const camJobs = new Map<string, CamJob>();
