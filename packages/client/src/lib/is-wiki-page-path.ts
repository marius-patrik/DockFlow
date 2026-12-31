import { wikiExtension } from './wiki-extension';

export function isWikiPagePath(path: string): boolean {
  if (!path || path.startsWith('/') || path.includes('\\')) return false;
  const segments = path.split('/');
  if (segments.some((segment) => segment === '' || segment === '.' || segment === '..')) {
    return false;
  }
  if (segments[0] === '.git') return false;
  return wikiExtension(path) !== null;
}
