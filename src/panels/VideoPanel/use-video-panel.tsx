/** Composes the Video panel hooks in their original order. */

import { useVideoPanelControls } from './use-video-panel-controls';
import { useVideoPanelCore } from './use-video-panel-core';
import { useVideoPanelHotkeys } from './use-video-panel-hotkeys';
import { useVideoPanelOpen } from './use-video-panel-open';

export function useVideoPanel() {
  const core = useVideoPanelCore();
  const open = useVideoPanelOpen({ ...core });
  const controls = useVideoPanelControls({ ...core, ...open });
  const hotkeys = useVideoPanelHotkeys({ ...core, ...open, ...controls });
  return { ...core, ...open, ...controls, ...hotkeys };
}

export type VideoPanelContext = ReturnType<typeof useVideoPanel>;
