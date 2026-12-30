import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { browserDownloads } from '@dockflow/client/db/browser-schema';
import { TRPCError } from '@trpc/server';
import { requireDb } from '../require-db';
import { BROWSER_DOWNLOADS_DIR } from './downloads-dir';
import { filenameFromUrl } from './filename-from-url';
import { safeDownloadFilename } from './safe-download-filename';
import { uniqueDownloadPath } from './unique-download-path';
import { upstreamFetch } from './upstream-fetch';
import { WORKSPACE_ROOT } from './workspace-root';

const MAX_DOWNLOAD_BYTES = 100 * 1024 * 1024;

export async function downloadToWorkspace(
  userId: string,
  rawUrl: string,
  options: {
    filename?: string | undefined;
    adBlock?: boolean | undefined;
    allowLocalNetwork?: boolean | undefined;
  } = {},
): Promise<{ id: number; filename: string; path: string; sizeBytes: number }> {
  const db = requireDb();
  const result = await upstreamFetch(rawUrl, {
    adBlock: options.adBlock ?? true,
    allowLocalNetwork: options.allowLocalNetwork,
    maxBytes: MAX_DOWNLOAD_BYTES,
  });
  if (result.status < 200 || result.status >= 300) {
    throw new TRPCError({
      code: 'BAD_GATEWAY',
      message: `Download failed: upstream ${result.status} ${result.statusText}`,
    });
  }
  const headerMap = new Map(result.headers.map(([k, v]) => [k.toLowerCase(), v]));
  const filename = safeDownloadFilename(
    options.filename ?? filenameFromUrl(result.finalUrl, headerMap.get('content-disposition')),
  );
  await mkdir(BROWSER_DOWNLOADS_DIR, { recursive: true });
  const target = await uniqueDownloadPath(filename);
  await writeFile(target, Buffer.from(result.body));
  const relativePath = path.relative(WORKSPACE_ROOT, target).split(path.sep).join('/');
  const [row] = await db
    .insert(browserDownloads)
    .values({
      userId,
      url: rawUrl,
      filename: path.basename(target),
      path: relativePath,
      mimeType: headerMap.get('content-type') ?? null,
      sizeBytes: result.body.byteLength,
      status: 'complete',
      completedAt: new Date(),
    })
    .returning({ id: browserDownloads.id });
  return {
    id: row!.id,
    filename: path.basename(target),
    path: relativePath,
    sizeBytes: result.body.byteLength,
  };
}
