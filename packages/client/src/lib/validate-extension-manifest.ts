import { validateFilterChain } from './validate-filter-chain';
import {
  EXTENSION_KINDS,
  type ExtensionKind,
  type ExtensionMatch,
  ID_PATTERN,
  PLAYLIST_FORMATS,
  type PlaylistFormat,
  VERSION_PATTERN,
  type VideoExtension,
} from './video-extensions';
import { stringList } from './video-extensions-string-list';
import { templateError } from './video-extensions-template-error';

export function validateExtensionManifest(input: unknown): {
  ok: boolean;
  extension: VideoExtension | null;
  errors: string[];
} {
  const errors: string[] = [];
  if (typeof input !== 'object' || input === null)
    return { ok: false, extension: null, errors: ['Manifest must be a JSON object'] };
  const raw = input as Record<string, unknown>;
  const id = typeof raw.id === 'string' ? raw.id.trim().toLowerCase() : '';
  if (!ID_PATTERN.test(id)) errors.push('id must be a lowercase slug (a-z, 0-9, -)');
  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 120) : '';
  if (!name) errors.push('name is required');
  const version = typeof raw.version === 'string' ? raw.version.trim() : '';
  if (!VERSION_PATTERN.test(version)) errors.push('version must look like 1.0.0');
  const kind = raw.kind as ExtensionKind;
  if (!EXTENSION_KINDS.includes(kind))
    errors.push(`kind must be one of ${EXTENSION_KINDS.join(', ')}`);
  const description =
    typeof raw.description === 'string' ? raw.description.trim().slice(0, 500) : '';
  const rawMatch = (typeof raw.match === 'object' && raw.match !== null ? raw.match : {}) as Record<
    string,
    unknown
  >;
  const match: ExtensionMatch = {
    hosts: stringList(rawMatch.hosts, 32, 253),
    pathSuffixes: stringList(rawMatch.pathSuffixes, 32, 64),
    urlIncludes: stringList(rawMatch.urlIncludes, 32, 128),
  };
  const extension: VideoExtension = {
    id,
    name,
    version,
    kind,
    description,
    builtin: false,
    match,
  };
  if (kind === 'playlist-parser') {
    const block = (
      typeof raw.playlist === 'object' && raw.playlist !== null ? raw.playlist : {}
    ) as Record<string, unknown>;
    const format = block.format as PlaylistFormat;
    if (!PLAYLIST_FORMATS.includes(format))
      errors.push(`playlist.format must be one of ${PLAYLIST_FORMATS.join(', ')}`);
    else
      extension.playlist = {
        format,
        itemsPath: typeof block.itemsPath === 'string' ? block.itemsPath.slice(0, 128) : undefined,
        urlField: typeof block.urlField === 'string' ? block.urlField.slice(0, 64) : undefined,
        titleField:
          typeof block.titleField === 'string' ? block.titleField.slice(0, 64) : undefined,
      };
    if (!match.hosts && !match.pathSuffixes && !match.urlIncludes)
      errors.push('playlist-parser needs a match (hosts, pathSuffixes or urlIncludes)');
  }
  if (kind === 'metadata-fetcher') {
    const block = (
      typeof raw.metadata === 'object' && raw.metadata !== null ? raw.metadata : {}
    ) as Record<string, unknown>;
    const error = templateError(block.endpoint, '{title}', 'metadata endpoint');
    if (error) errors.push(error);
    const provides = block.provides;
    if (provides !== 'poster' && provides !== 'subtitles' && provides !== 'both')
      errors.push('metadata.provides must be poster, subtitles or both');
    else if (!error) extension.metadata = { endpoint: block.endpoint as string, provides };
  }
  if (kind === 'filter') {
    const block = (
      typeof raw.filter === 'object' && raw.filter !== null ? raw.filter : {}
    ) as Record<string, unknown>;
    const checked = validateFilterChain(block.chain);
    if (!checked.ok) errors.push(checked.error ?? 'Invalid filter chain');
    else extension.filter = { chain: checked.chain };
  }
  if (kind === 'source') {
    const block = (
      typeof raw.source === 'object' && raw.source !== null ? raw.source : {}
    ) as Record<string, unknown>;
    const error = templateError(block.urlTemplate, '{query}', 'source');
    if (error) errors.push(error);
    else extension.source = { urlTemplate: block.urlTemplate as string };
  }
  return { ok: errors.length === 0, extension: errors.length === 0 ? extension : null, errors };
}
