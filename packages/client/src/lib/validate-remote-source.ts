import type { LibrarySourceKind, RemoteSourceConfig } from './music-library-sources';
import { text } from './music-library-sources-text';

export function validateRemoteSource(
  kind: LibrarySourceKind,
  config: RemoteSourceConfig,
): {
  ok: boolean;
  kind: LibrarySourceKind;
  errors: string[];
  endpoints: string[];
  summary: string;
} {
  const errors: string[] = [];
  const endpoints: string[] = [];
  const urlText = text(config.url, 1024);
  let url: URL | null = null;
  if (['subsonic', 'jellyfin', 'webdav'].includes(kind)) {
    try {
      url = new URL(urlText);
      if (!['http:', 'https:'].includes(url.protocol)) errors.push('URL must be http or https.');
      if (url.username || url.password)
        errors.push('Put credentials in the username/password fields, not the URL.');
    } catch {
      errors.push('Enter a valid server URL.');
    }
    if (!text(config.username, 200)) errors.push('Username is required.');
    if (!config.password)
      errors.push('Password is required (stored only in .env / vault, never echoed).');
  }
  if (url && errors.length === 0) {
    const base = url.toString().replace(/\/+$/, '');
    if (kind === 'subsonic') {
      endpoints.push(
        `${base}/rest/ping.view`,
        `${base}/rest/getAlbumList2.view`,
        `${base}/rest/stream.view`,
      );
    } else if (kind === 'jellyfin') {
      endpoints.push(`${base}/System/Info`, `${base}/Users/AuthenticateByName`, `${base}/Items`);
    } else if (kind === 'webdav') {
      endpoints.push(`${base}/ (PROPFIND Depth: 1)`);
    }
  }
  if (kind === 's3') {
    const bucket = text(config.bucket, 255).toLowerCase();
    const region = text(config.region, 64);
    if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket))
      errors.push('Enter a valid S3 bucket name.');
    if (!/^[a-z]{2}(-[a-z]+)+-\d$/.test(region)) errors.push('Enter a region like eu-central-1.');
    if (errors.length === 0) {
      endpoints.push(
        `https://${bucket}.s3.${region}.amazonaws.com/${text(config.prefix, 512).replace(/^\/+/, '')}`,
      );
    }
  }
  if (kind === 'smb-nfs') {
    const path = text(config.path, 1024);
    if (!path) errors.push('Enter the mounted path on the server host.');
    else if (path.split('/').includes('..'))
      errors.push('Mounted path must not contain .. segments.');
    else endpoints.push(`mounted folder root: ${path}`);
  }
  if (kind === 'local-folder') {
    const path = text(config.path, 1024);
    if (!path || path.startsWith('/') || path.split('/').includes('..')) {
      errors.push('Enter a workspace-relative folder path.');
    } else endpoints.push(`library root: ${path}`);
  }
  const ok = errors.length === 0;
  return {
    ok,
    kind,
    errors,
    endpoints,
    summary: ok
      ? `${kind} source configuration is valid; live mirror sync uses these endpoints with your credentials.`
      : `${kind} source configuration needs attention.`,
  };
}
