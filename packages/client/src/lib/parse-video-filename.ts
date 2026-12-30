import { NOISE, type ParsedVideoName } from './video-library';

export function parseVideoFilename(name: string): ParsedVideoName {
  const base = name.replace(/\.[a-z0-9]{2,4}$/i, '');
  const ep = base.match(/[Ss](\d{1,2})[Ee](\d{1,3})/) ?? base.match(/\b(\d{1,2})x(\d{1,3})\b/);
  const yearMatch = base.match(/\b(19\d{2}|20\d{2})\b/);
  let title = base;
  if (ep?.index !== undefined) title = base.slice(0, ep.index);
  else if (yearMatch?.index !== undefined && yearMatch.index > 0)
    title = base.slice(0, yearMatch.index);
  title = title
    .replace(NOISE, ' ')
    .replace(/[._]+/g, ' ')
    .replace(/[[\](){}-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return {
    title: title || base,
    year: yearMatch ? Number(yearMatch[1]) : null,
    season: ep ? Number(ep[1]) : null,
    episode: ep ? Number(ep[2]) : null,
    kind: ep ? 'show' : yearMatch ? 'movie' : 'other',
  };
}
