export interface RenderFrameOptions {
  opacityScale?: number | undefined;
  explodeScale?: number | undefined;
  modelRotationDeg?: number | undefined;
  trailSegments?: Array<[[number, number, number], [number, number, number]]> | undefined;
  cameraOverride?: { azimuthDeg: number; elevationDeg: number; distanceScale: number } | undefined;
}

export interface CadRenderJob {
  id: string;
  userId: string;
  status: 'running' | 'done' | 'cancelled' | 'error';
  progress: number;
  total: number;
  completed: number;
  cancelled: boolean;
  results: Array<{
    sceneName: string;
    filename: string;
    width: number;
    height: number;
    base64: string;
  }>;
  error?: string | undefined;
}

export const cadRenderJobs = new Map<string, CadRenderJob>();
