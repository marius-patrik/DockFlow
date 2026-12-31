import { type ContainerEntry, VIDEO_CONTAINERS } from './video-containers';

export function containerById(id: string): ContainerEntry | null {
  return VIDEO_CONTAINERS.find((container) => container.id === id) ?? null;
}
