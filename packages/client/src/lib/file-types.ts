/**
 * Canonical file-type registry (#1818): advertised equals openable.
 * Core document/image/illustrator sets and routing live in
 * @dockflow/lib/file-types (shared with plugins); music/video sets
 * derive here from their catalogues. Music/video/image explorer
 * routing stays the editor until a path handoff loads the file —
 * the registry records that honestly instead of claiming a route
 * that loads nothing.
 */

import {
  DOCUMENT_FILE_EXTENSIONS,
  ILLUSTRATOR_EXTENSIONS,
  IMAGE_EXTENSIONS,
} from '@dockflow/lib/file-types';
import { AUDIO_FILE_EXTENSIONS } from '@/lib/music-formats';
import { VIDEO_EXTENSIONS } from '@/lib/video-library';

export {
  DOCUMENT_FILE_EXTENSIONS,
  type FileRoutePanel,
  fileExtension,
  ILLUSTRATOR_EXTENSIONS,
  IMAGE_EXTENSIONS,
  routeForPath,
} from '@dockflow/lib/file-types';

/** Music advertised set, derived from the format catalogue. */
export const MUSIC_FILE_EXTENSIONS: readonly string[] = AUDIO_FILE_EXTENSIONS;

/** Video advertised set (scan/open), without the leading dot. */
export const VIDEO_FILE_EXTENSIONS: readonly string[] = [...VIDEO_EXTENSIONS].map((ext) =>
  ext.replace(/^\./, ''),
);

export interface FileTypeFamily {
  panel: 'document' | 'music' | 'video' | 'image' | 'illustrator';
  extensions: readonly string[];
  explorerRoute: 'panel' | 'editor';
}

export const FILE_TYPE_FAMILIES: readonly FileTypeFamily[] = [
  { panel: 'document', extensions: DOCUMENT_FILE_EXTENSIONS, explorerRoute: 'panel' },
  { panel: 'illustrator', extensions: ILLUSTRATOR_EXTENSIONS, explorerRoute: 'panel' },
  { panel: 'music', extensions: MUSIC_FILE_EXTENSIONS, explorerRoute: 'editor' },
  { panel: 'video', extensions: VIDEO_FILE_EXTENSIONS, explorerRoute: 'editor' },
  { panel: 'image', extensions: IMAGE_EXTENSIONS, explorerRoute: 'editor' },
];

/** File-picker accept string derived from a family's set. */
export function acceptForPanel(panel: FileTypeFamily['panel']): string {
  const family = FILE_TYPE_FAMILIES.find((entry) => entry.panel === panel);
  return (family?.extensions ?? []).map((ext) => `.${ext}`).join(',');
}
