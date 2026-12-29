import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { TRPCError } from '@trpc/server';
import type { WikiClone } from './wiki-clone';
import { MAX_PAGE_BYTES } from './wiki-constants';

export async function readWikiPageFile(clone: WikiClone, pagePath: string): Promise<string> {
  const absolute = path.join(clone.dir, pagePath);
  const info = await stat(absolute).catch(() => null);
  if (!info?.isFile()) {
    throw new TRPCError({ code: 'NOT_FOUND', message: `Wiki page ${pagePath} not found` });
  }
  if (info.size > MAX_PAGE_BYTES) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: `Wiki page ${pagePath} is larger than 1 MiB`,
    });
  }
  return readFile(absolute, 'utf8');
}
