import type { ContainerEntry, ContainerKind, ContainerStatus } from './video-containers';

export const entry = (
  id: string,
  label: string,
  extensions: string[],
  probeFormats: string[],
  kind: ContainerKind,
  status: ContainerStatus,
  note: string,
): ContainerEntry => ({ id, label, extensions, probeFormats, kind, status, note });
