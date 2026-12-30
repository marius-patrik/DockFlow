import { imageThumbnailProducer } from './image-thumbnail-producer';
import type { JobHandler } from './job-types';
import { createMediaDerivativeHandler } from './media-derivative-handler';
import { workspaceErasureHandler } from './workspace-erasure-handler';
import { workspaceExportHandler } from './workspace-export-handler';

/**
 * The handlers the server worker registers at startup
 * (database.md §2/§9/§15): async workspace export and erasure,
 * and media derivatives with the image-thumbnail producer.
 * Further derivative producers (waveform, proxy) register here as
 * their recipes land; until then those kinds dead-letter visibly
 * if enqueued, never complete empty.
 */
export const builtInJobHandlers: readonly JobHandler[] = [
  workspaceExportHandler,
  workspaceErasureHandler,
  createMediaDerivativeHandler([imageThumbnailProducer]),
];
