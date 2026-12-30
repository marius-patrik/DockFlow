import { parseDirectoryRecords } from '@dockflow/client/lib/parse-directory-records';
import { parseVolumeDescriptor } from '@dockflow/client/lib/parse-volume-descriptor';
import { TRPCError } from '@trpc/server';
import { type IsoFile, MAX_ENTRIES } from './disc-source-types';

export async function readIso(abs: string): Promise<{ label: string; files: IsoFile[] }> {
  const file = Bun.file(abs);
  if (file.size < 17 * 2048)
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Not an ISO9660 image (too small)' });
  let volume = null as ReturnType<typeof parseVolumeDescriptor>;
  for (let sector = 16; sector < 32; sector++) {
    const bytes = new Uint8Array(
      await file.slice(sector * 2048, sector * 2048 + 2048).arrayBuffer(),
    );
    if (bytes[0] === 255) break; // terminator
    const parsed = parseVolumeDescriptor(bytes);
    if (parsed?.joliet) {
      volume = parsed;
      break;
    }
    volume ??= parsed;
  }
  if (!volume)
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'Not an ISO9660 image (no volume descriptor)',
    });
  const files: IsoFile[] = [];
  const walk = async (
    extent: number,
    size: number,
    prefix: string,
    depth: number,
  ): Promise<void> => {
    if (depth > 8 || files.length >= MAX_ENTRIES) return;
    const data = new Uint8Array(
      await file.slice(extent * volume!.blockSize, extent * volume!.blockSize + size).arrayBuffer(),
    );
    for (const entry of parseDirectoryRecords(data, volume!.joliet)) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDir) await walk(entry.extent, entry.size, rel, depth + 1);
      else files.push({ path: rel, sizeBytes: entry.size, extent: entry.extent });
    }
  };
  await walk(volume.rootExtent, volume.rootSize, '', 0);
  return { label: volume.label, files };
}
