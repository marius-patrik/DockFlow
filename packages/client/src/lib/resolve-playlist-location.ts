/** Join a relative playlist location onto the folder the file came from. */
export function resolvePlaylistLocation(location: string, basePath?: string | null): string {
  if (!basePath || /^[a-z][a-z0-9+.-]*:/i.test(location) || location.startsWith('/')) {
    return location;
  }
  const base = basePath.replace(/[\\/]+$/, '');
  const joined = `${base}/${location.replace(/\\/g, '/')}`;
  const parts: string[] = [];
  for (const part of joined.split('/')) {
    if (part === '.' || part === '') {
      if (parts.length === 0 && joined.startsWith('/')) parts.push('');
      continue;
    }
    if (part === '..') parts.pop();
    else parts.push(part);
  }
  return parts.join('/') || location;
}
