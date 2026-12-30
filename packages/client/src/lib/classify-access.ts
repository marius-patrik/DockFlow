import {
  ACCESS_MODULES,
  type AccessClassification,
  ARCHIVE_EXT,
  DASH_EXT,
  HLS_EXT,
  ISO_EXT,
} from './video-access';

export function classifyAccess(raw: string): AccessClassification {
  const input = (raw ?? '').trim().slice(0, 4096);
  if (!input) {
    return {
      module: null,
      scheme: '',
      displayUrl: '',
      hasCredentials: false,
      playable: false,
      reason: 'Empty address.',
    };
  }
  const schemeMatch =
    /^([a-z][a-z0-9+.-]*):\/\//i.exec(input) ?? /^([a-z][a-z0-9+.-]*):/i.exec(input);
  let scheme = schemeMatch ? (schemeMatch[1] ?? '').toLowerCase() : 'file';
  if (scheme === 'http' || scheme === 'https') {
    if (HLS_EXT.test(input)) scheme = 'hls';
    else if (DASH_EXT.test(input)) scheme = 'dash';
  }
  if (scheme === 'file') {
    if (ARCHIVE_EXT.test(input)) scheme = 'zip';
    else if (ISO_EXT.test(input)) scheme = 'iso';
  }
  const found = ACCESS_MODULES.find((m) => m.schemes.includes(scheme)) ?? null;
  let displayUrl = input;
  let hasCredentials = false;
  try {
    const url = new URL(input);
    if (url.username || url.password) {
      hasCredentials = true;
      url.username = '';
      url.password = '';
      displayUrl = url.toString();
    }
  } catch {
    displayUrl = input.replace(/\/\/[^/@\s]+@/, '//');
    hasCredentials = displayUrl !== input;
  }
  if (!found) {
    return {
      module: null,
      scheme,
      displayUrl,
      hasCredentials,
      playable: false,
      reason: `No access module for “${scheme}”.`,
    };
  }
  const playable = found.status === 'ready' || found.status === 'partial';
  return {
    module: found,
    scheme,
    displayUrl,
    hasCredentials,
    playable,
    reason: playable ? found.note : `${found.label} is ${found.status}: ${found.note}`,
  };
}
