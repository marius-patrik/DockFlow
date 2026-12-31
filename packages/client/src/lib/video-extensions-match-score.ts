import type { VideoExtension } from './video-extensions';

export function matchScore(ext: VideoExtension, url: URL): number {
  const host = url.hostname.toLowerCase();
  const path = url.pathname.toLowerCase();
  const whole = url.toString().toLowerCase();
  let score = 0;
  if (ext.match.hosts?.some((entry) => host === entry || host.endsWith(`.${entry}`))) score = 3;
  else if (ext.match.pathSuffixes?.some((suffix) => path.endsWith(suffix))) score = 2;
  else if (ext.match.urlIncludes?.some((needle) => whole.includes(needle))) score = 1;
  return score;
}
