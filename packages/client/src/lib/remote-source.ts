import { REMOTE_SOURCES, type RemoteSourceDescriptor } from './music-remote-sources';

export function remoteSource(id: string): RemoteSourceDescriptor | null {
  return REMOTE_SOURCES.find((source) => source.id === id) ?? null;
}
