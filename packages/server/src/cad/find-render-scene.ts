import { defaultRenderScene } from '@dockflow/plugin-cad/functions/default-render-scene';
import type { CadDesign, CadRenderScene } from '@dockflow/plugin-cad/functions/cad-types';

export function findRenderScene(
  document: CadDesign,
  scene: CadRenderScene | undefined,
  sceneId: string | undefined,
): CadRenderScene {
  if (scene) return scene;
  return (
    (document.renderScenes ?? []).find((entry) => entry.id === sceneId) ??
    document.renderScenes?.[0] ??
    defaultRenderScene()
  );
}
