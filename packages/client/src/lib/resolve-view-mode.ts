import { VIDEO_VIEW_MODES, type VideoViewMode, type VideoViewState } from './video-interface';

export function resolveViewMode(mode: unknown, fullscreen: boolean): VideoViewState {
  const resolved: VideoViewMode = VIDEO_VIEW_MODES.includes(mode as VideoViewMode)
    ? (mode as VideoViewMode)
    : 'normal';
  if (resolved === 'minimal')
    return { mode: resolved, showSidebar: false, showTransport: false, controllerOnly: false };
  if (resolved === 'fullscreen-controller' && fullscreen)
    return { mode: resolved, showSidebar: false, showTransport: true, controllerOnly: true };
  return { mode: resolved, showSidebar: true, showTransport: true, controllerOnly: false };
}
