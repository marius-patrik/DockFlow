import { type ContainerStatus, VIDEO_CONTAINERS } from './video-containers';

/* Catalogue summary ----------------------------------------------------- */

export function containersCatalogue() {
  const count = (status: ContainerStatus) =>
    VIDEO_CONTAINERS.filter((container) => container.status === status).length;
  return {
    containers: VIDEO_CONTAINERS,
    total: VIDEO_CONTAINERS.length,
    playable: count('playable'),
    partial: count('partial'),
    statusOnly: count('status-only'),
    extensions: VIDEO_CONTAINERS.flatMap((container) => container.extensions).sort(),
  };
}
