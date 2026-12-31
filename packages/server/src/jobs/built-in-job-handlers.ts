import { accountErasureHandler } from './account-erasure-handler';
import { audioWaveformProducer } from './audio-waveform-producer';
import { hlsProducer } from './hls-producer';
import { imageThumbnailProducer } from './image-thumbnail-producer';
import type { JobHandler } from './job-types';
import { createMediaDerivativeHandler } from './media-derivative-handler';
import { videoProxyProducer } from './video-proxy-producer';
import { workspaceErasureHandler } from './workspace-erasure-handler';
import { workspaceExportHandler } from './workspace-export-handler';

/**
 * The handlers the server worker registers at startup
 * (database.md §2/§9/§15): async workspace export, workspace and
 * account erasure, and media derivatives with the thumbnail, waveform, proxy
 * and HLS producers the upload flow enqueues. A derivative kind with no
 * producer registered here dead-letters visibly if enqueued,
 * never completes empty.
 */
export const builtInJobHandlers: readonly JobHandler[] = [
  workspaceExportHandler,
  workspaceErasureHandler,
  accountErasureHandler,
  createMediaDerivativeHandler([
    imageThumbnailProducer,
    audioWaveformProducer,
    videoProxyProducer,
    hlsProducer,
  ]),
];
