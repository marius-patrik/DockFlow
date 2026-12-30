import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { buildDiscExtractArgs } from '@dockflow/client/lib/build-disc-extract-args';
import type { DvdTitlePlan } from '@dockflow/client/lib/video-disc-navigation';
import { CAPTURE_DIR, type DiscNavigation, FFMPEG } from './disc-source-types';
import { runFfmpegOrThrow } from './run-ffmpeg-or-throw';
import { slug } from './slug';

/** DVD title extraction for a chosen angle: assemble the selected
 * cells' sector ranges from the title VOB set in playback order,
 * then stream-copy to MKV. */
export async function extractDvdTitle(
  nav: DiscNavigation,
  titleFiles: string[],
  plan: DvdTitlePlan,
  outAbs: string,
): Promise<void> {
  const absFiles: string[] = [];
  for (const rel of titleFiles) absFiles.push(await nav.source.materialize(rel));
  const sizes: number[] = [];
  for (const file of absFiles) sizes.push(Bun.file(file).size);
  const workDir = path.join(CAPTURE_DIR, 'dvd-extract');
  await mkdir(workDir, { recursive: true });
  const tmpVob = path.join(
    workDir,
    `${slug(nav.source.inspection.label)}-title-${plan.titleNumber}.vob`,
  );
  const writer = Bun.file(tmpVob).writer();
  try {
    for (const cell of plan.cells) {
      let byteStart = cell.firstSector * 2048;
      let remaining = (cell.lastSector - cell.firstSector + 1) * 2048;
      let fileIndex = 0;
      while (fileIndex < absFiles.length && byteStart >= sizes[fileIndex]!) {
        byteStart -= sizes[fileIndex]!;
        fileIndex++;
      }
      while (remaining > 0 && fileIndex < absFiles.length) {
        const available = sizes[fileIndex]! - byteStart;
        const take = Math.min(remaining, available);
        let offset = byteStart;
        let left = take;
        while (left > 0) {
          const chunk = Math.min(left, 8 * 1024 * 1024);
          await writer.write(
            await Bun.file(absFiles[fileIndex]!)
              .slice(offset, offset + chunk)
              .arrayBuffer(),
          );
          offset += chunk;
          left -= chunk;
        }
        remaining -= take;
        fileIndex++;
        byteStart = 0;
      }
    }
  } finally {
    await writer.end();
  }
  await runFfmpegOrThrow(buildDiscExtractArgs(FFMPEG, [tmpVob], outAbs), 'DVD title extraction');
}
