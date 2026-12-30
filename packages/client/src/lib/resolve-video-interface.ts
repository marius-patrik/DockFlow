import { formatVideoStatus } from './format-video-status';
import { interfaceSettingsFromValues } from './interface-settings-from-values';
import { parseIdList } from './parse-id-list';
import { parsePlaylistColumns } from './parse-playlist-columns';
import { resolveAccessibility } from './resolve-accessibility';
import { resolveViewMode } from './resolve-view-mode';
import {
  VIDEO_DOCKED_SECTIONS,
  VIDEO_TOOLBAR_CONTROLS,
  type VideoStatusInput,
} from './video-interface';

export function resolveVideoInterface(
  values: Record<string, unknown>,
  runtime: { fullscreen?: boolean; mediaReducedMotion?: boolean; locale?: string } = {},
  status: VideoStatusInput = {},
) {
  const settings = interfaceSettingsFromValues(values);
  return {
    settings,
    view: resolveViewMode(settings.viewMode, runtime.fullscreen === true),
    toolbar: parseIdList(settings.toolbarControls, VIDEO_TOOLBAR_CONTROLS),
    columns: parsePlaylistColumns(settings.playlistColumns),
    sections: parseIdList(settings.dockedSections, VIDEO_DOCKED_SECTIONS),
    accessibility: resolveAccessibility(settings, runtime.mediaReducedMotion === true),
    statusLine: settings.statusReadout ? formatVideoStatus(status, runtime.locale ?? 'en') : '',
  };
}
