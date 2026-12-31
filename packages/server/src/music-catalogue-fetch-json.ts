import { musicRemoteFetchJson } from './music-remote-fetch-json';

export async function fetchJson<T>(provider: string, url: string): Promise<T | null> {
  return musicRemoteFetchJson<T>(provider, url);
}
