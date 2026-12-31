import { stripCredentials } from './strip-credentials';
import type { PlaylistRow } from './video-playlist';
import { escapeXml } from './video-playlist-escape-xml';

/** XSPF export (the import side already parses XSPF). */
export function serializeXspf(name: string, rows: PlaylistRow[]): string {
  const tracks = rows
    .map((row) => {
      const parts = [
        `      <location>${escapeXml(stripCredentials(row.target))}</location>`,
        `      <title>${escapeXml(row.title)}</title>`,
      ];
      if (row.artist) parts.push(`      <creator>${escapeXml(row.artist)}</creator>`);
      if (row.album) parts.push(`      <album>${escapeXml(row.album)}</album>`);
      if (row.track !== null) parts.push(`      <trackNum>${row.track}</trackNum>`);
      if (row.durationSec !== null)
        parts.push(`      <duration>${Math.round(row.durationSec * 1000)}</duration>`);
      return `    <track>\n${parts.join('\n')}\n    </track>`;
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<playlist version="1" xmlns="http://xspf.org/ns/0/">\n  <title>${escapeXml(name)}</title>\n  <trackList>\n${tracks}\n  </trackList>\n</playlist>\n`;
}
