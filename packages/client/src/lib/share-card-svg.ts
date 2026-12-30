import type { ShareKind } from './music-social';
import { formatTimestamp } from './music-social-format-timestamp';
import { shareCardHues } from './share-card-hues';
import { wrapCardText } from './wrap-card-text';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Share-card artwork as a 1200×630 SVG (Open-Graph size). Artwork, when
 * supplied as a data URI, sits in a rounded square on the left; the
 * gradient is seeded by the title so a share always looks the same.
 * The server rasterises this to PNG with sharp.
 */
export function shareCardSvg(input: {
  title: string;
  artist: string;
  album: string;
  kind: ShareKind;
  ownerName: string;
  startSec: number;
  artworkDataUri: string | null;
}): string {
  const hues = shareCardHues(`${input.artist} ${input.title}`);
  const titleLines = wrapCardText(input.title, 26, 3);
  const titleSvg = titleLines
    .map(
      (line, index) =>
        `<text x="520" y="${238 + index * 64}" font-family="sans-serif" font-size="54" font-weight="700" fill="#ffffff">${escapeXml(line)}</text>`,
    )
    .join('');
  const subtitle = [input.artist, input.album].filter(Boolean).join(' · ');
  const kindLabel =
    input.kind === 'playlist' ? 'Playlist' : input.kind === 'album' ? 'Album' : 'Track';
  const start = input.startSec > 0 ? ` · starts at ${formatTimestamp(input.startSec)}` : '';
  const artwork = input.artworkDataUri
    ? `<clipPath id="art"><rect x="80" y="115" width="400" height="400" rx="24"/></clipPath><image href="${escapeXml(input.artworkDataUri)}" x="80" y="115" width="400" height="400" preserveAspectRatio="xMidYMid slice" clip-path="url(#art)"/>`
    : `<rect x="80" y="115" width="400" height="400" rx="24" fill="hsla(${hues.to},70%,45%,0.55)"/><text x="280" y="345" text-anchor="middle" font-family="sans-serif" font-size="160" fill="#ffffff">♪</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hues.from},65%,32%)"/><stop offset="1" stop-color="hsl(${hues.to},65%,18%)"/></linearGradient></defs><rect width="1200" height="630" fill="url(#bg)"/>${artwork}<text x="520" y="160" font-family="sans-serif" font-size="26" letter-spacing="4" fill="#ffffff" opacity="0.75">${escapeXml(kindLabel.toUpperCase())}${escapeXml(start)}</text>${titleSvg}<text x="520" y="${238 + titleLines.length * 64 + 16}" font-family="sans-serif" font-size="34" fill="#ffffff" opacity="0.9">${escapeXml(wrapCardText(subtitle, 38, 1)[0] ?? '')}</text><text x="520" y="560" font-family="sans-serif" font-size="26" fill="#ffffff" opacity="0.7">Shared by ${escapeXml(input.ownerName)} · Dockflow Music</text></svg>`;
}
