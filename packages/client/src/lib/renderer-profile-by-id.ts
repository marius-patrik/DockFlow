import { RENDERER_PROFILES, type RendererProfile } from './video-cast';

export function rendererProfileById(id: string): RendererProfile {
  return (RENDERER_PROFILES.find((profile) => profile.id === id) ?? RENDERER_PROFILES[2])!;
}
