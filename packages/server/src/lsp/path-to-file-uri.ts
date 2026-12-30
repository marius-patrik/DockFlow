import { pathToFileURL } from 'node:url';

/** Absolute path -> canonical file:// URI (percent-encoded). */
export function pathToFileUri(absPath: string): string {
  return pathToFileURL(absPath).href;
}
