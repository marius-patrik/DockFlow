import {
  VIDEO_VIEW_MODES,
  type VideoInterfaceSettings,
  type VideoViewMode,
} from './video-interface';

export function interfaceSettingsFromValues(
  values: Record<string, unknown>,
): VideoInterfaceSettings {
  const text = (key: string) => (typeof values[key] === 'string' ? (values[key] as string) : '');
  return {
    viewMode: VIDEO_VIEW_MODES.includes(values['video.viewMode'] as VideoViewMode)
      ? (values['video.viewMode'] as VideoViewMode)
      : 'normal',
    toolbarControls: text('video.toolbarControls'),
    playlistColumns: text('video.playlistColumns'),
    dockedSections: text('video.dockedSections'),
    statusReadout: values['video.statusReadout'] !== false,
    reducedMotion:
      values['video.reducedMotion'] === 'on' || values['video.reducedMotion'] === 'off'
        ? (values['video.reducedMotion'] as 'on' | 'off')
        : 'auto',
    highContrast: values['video.highContrast'] === true,
    colourBlindSafe: values['video.colourBlindSafe'] === true,
  };
}
