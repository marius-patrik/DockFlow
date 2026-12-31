import { originFor } from './github-code-origin-for';

/** Blob permalink on the connected host, optionally pinned to lines. */
export function filePermalink(
  fullName: string,
  ref: string,
  path: string,
  lineStart?: number,
  lineEnd?: number,
  hostname?: string | null,
): string {
  const encodedPath = path.split('/').map(encodeURIComponent).join('/');
  const anchor =
    lineStart && lineStart > 0
      ? `#L${lineStart}${lineEnd && lineEnd > lineStart ? `-L${lineEnd}` : ''}`
      : '';
  return `${originFor(hostname)}/${fullName}/blob/${encodeURIComponent(ref)}/${encodedPath}${anchor}`;
}
