import { PanelLoading, SignInRequired } from '@/components/PanelStates';
import { imageUiFontScale } from '@/lib/image-workspace';
import { ImagePanelCanvasSection } from './ImagePanelCanvasSection';
import { ImagePanelSidebarSection } from './ImagePanelSidebarSection';
import { useImagePanel } from './use-image-panel';

export function ImagePanel() {
  const state = useImagePanel();
  if (!state.session) return <SignInRequired />;
  if (state.list.isLoading) return <PanelLoading layout="cards" label="Loading images…" />;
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
