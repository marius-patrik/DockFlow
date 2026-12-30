import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  normalizePresetContentState,
  type PresetContentState,
  SAMPLE_IMAGES,
  sampleSvg,
} from '@dockflow/plugin-image/functions/image-presets';
import sharp from 'sharp';

/**
 * Slice 17 server side: presets & content libraries (§32) persistence.
 * The user preset library (items, groups/folders, order, thumbnail
 * size) persists per account in `_preset-content.json` beside the
 * account's image documents, like the slice-16 tool options. Sample
 * images render from their procedural SVG scenes via sharp into real
 * PNG documents. All shaping/validation lives in the pure lib.
 */

const root = join(process.cwd(), 'data', 'image-docs');
const dirFor = (userId: string) => join(root, userId.replace(/[^\w-]/g, ''));

export async function loadPresetContent(userId: string): Promise<PresetContentState> {
  try {
    return normalizePresetContentState(
      JSON.parse(await readFile(join(dirFor(userId), '_preset-content.json'), 'utf8')),
    );
  } catch {
    return normalizePresetContentState(null);
  }
}

export async function savePresetContent(
  userId: string,
  state: unknown,
): Promise<PresetContentState> {
  const normalized = normalizePresetContentState(state);
  await mkdir(dirFor(userId), { recursive: true });
  await writeFile(join(dirFor(userId), '_preset-content.json'), JSON.stringify(normalized));
  return normalized;
}

export async function renderSamplePng(sampleId: string): Promise<{ name: string; png: Buffer }> {
  const sample = SAMPLE_IMAGES.find((s) => s.id === sampleId);
  if (!sample) throw new Error(`Unknown sample image ${sampleId}`);
  const png = await sharp(Buffer.from(sampleSvg(sample)))
    .png()
    .toBuffer();
  return { name: sample.name, png };
}
