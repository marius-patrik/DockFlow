import type { CadDesign, CadRecomputeResult, CadRenderScene } from '@dockflow/plugin-cad/functions/cad-types';
import type { CadRenderJob } from './cad-render';
import { renderDesignPng } from './render-design-png';

export async function runRenderQueue(
  job: CadRenderJob,
  design: CadDesign,
  result: CadRecomputeResult,
  scenes: CadRenderScene[],
) {
  try {
    for (const scene of scenes) {
      if (job.cancelled) {
        job.status = 'cancelled';
        return;
      }
      const rendered = await renderDesignPng(design, result, scene, {}, (fraction) => {
        job.progress = (job.completed + fraction) / Math.max(1, job.total);
        return !job.cancelled;
      });
      job.results.push({
        sceneName: scene.name,
        filename: rendered.filename,
        width: rendered.width,
        height: rendered.height,
        base64: rendered.base64,
      });
      job.completed++;
      job.progress = job.completed / Math.max(1, job.total);
    }
    job.status = job.cancelled ? 'cancelled' : 'done';
    job.progress = job.status === 'done' ? 1 : job.progress;
  } catch (error) {
    if (job.cancelled) {
      job.status = 'cancelled';
      return;
    }
    job.status = 'error';
    job.error = error instanceof Error ? error.message : 'render failed';
  }
}
