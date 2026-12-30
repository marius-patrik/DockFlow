import { PanelLoading, SignInRequired } from '@dockflow/lib/components/PanelStates';
import { imageUiFontScale } from '../functions/image-workspace';
import { imageUiFontScale } from '@dockflow/plugin-image/functions/image-workspace';
import { PanelLoading, SignInRequired } from '@/components/PanelStates';
import { ImagePanelCanvasSection } from './ImagePanelCanvasSection';
import { ImagePanelSidebarSection } from './ImagePanelSidebarSection';
import { useImagePanel } from './use-image-panel';

export function ImagePanel() {
  const state = useImagePanel();
  if (!state.session) return <SignInRequired />;
  if (state.list.isLoading) return <PanelLoading label="Loading images…" />;
  return (
    <div
      className="flex h-full min-h-0"
      style={{ fontSize: `${imageUiFontScale(state.imagePrefs)}rem` }}
    >
      <ImagePanelCanvasSection state={state} />
      <ImagePanelSidebarSection state={state} />
    </div>
  );
}
