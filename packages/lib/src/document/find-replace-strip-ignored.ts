import type { DocumentFindOptions } from '@dockflow/lib/document/find-replace';

export function stripIgnored(query: string, options: DocumentFindOptions): string {
  let out = query;
  if (options.ignoreWhitespace) out = out.replace(/\s+/g, '');
  if (options.ignorePunctuation) out = out.replace(/[^\p{L}\p{N}\s]/gu, '');
  return out;
}
