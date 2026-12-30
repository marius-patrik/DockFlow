import type { BlenderRenderSettings } from '../scene-types';

/** Metadata stamp text for a render slot. */
export function metadataStamp(
  settings: BlenderRenderSettings,
  frame: number,
  sceneName: string,
  cameraName: string,
  notes: string,
  when: Date,
): string {
  if (!settings.output.metadata) return '';
  const planWidth = Math.round((settings.output.width * settings.output.percentage) / 100);
  const planHeight = Math.round((settings.output.height * settings.output.percentage) / 100);
  return [
    `Scene: ${sceneName}`,
    `Camera: ${cameraName}`,
    `Frame: ${frame}`,
    `Engine: ${settings.engine}`,
    `Resolution: ${planWidth}x${planHeight}`,
    `Date: ${when.toISOString().slice(0, 10)}`,
    `Time: ${when.toISOString().slice(11, 19)}`,
    ...(notes ? [`Notes: ${notes}`] : []),
  ].join(' | ');
}
