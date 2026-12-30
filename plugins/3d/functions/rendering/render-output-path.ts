import type { BlenderRenderSettings } from '../scene-types';
import { FORMAT_EXTENSIONS } from './render-plan-types';

/** Output filename for a frame: `####` runs become zero-padded frame
 * numbers (Blender convention); no `#` appends the frame. */
export function renderOutputPath(settings: BlenderRenderSettings, frame: number): string {
  const { pathPattern, format, ffmpegContainer } = settings.output;
  const extension = format === 'ffmpeg' ? ffmpegContainer : FORMAT_EXTENSIONS[format];
  let path = pathPattern;
  if (/#/.test(path)) {
    path = path.replace(/#+/g, (run) => String(Math.abs(frame)).padStart(run.length, '0'));
    if (frame < 0) path = path.replace(/(\d+)(?!.*\d)/, '-$1');
  } else if (format !== 'ffmpeg') {
    path = `${path}${String(frame).padStart(4, '0')}`;
  }
  return /\.[a-z0-9]+$/i.test(path) ? path : `${path}.${extension}`;
}
