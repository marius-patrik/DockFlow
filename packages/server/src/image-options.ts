import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  diffToolOptions,
  normalizePresetLibrary,
  normalizeToolOptionsState,
  type PresetLibrary,
  type ToolOptionsState,
} from '@dockflow/client/lib/image-options';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

/**
 * Slice 16 server side: options bar & dialogs (§30/§31) persistence.
 * Per-tool options persist per account across documents/sessions in
 * `_tool-options.json` and the Preset Manager library in
 * `_presets.json`, both beside the account's image documents
 * (excluded from the document list). Only non-default option values
 * are stored. All shaping/validation lives in the pure lib.
 */

const root = join(process.cwd(), 'data', 'image-docs');
const dirFor = (userId: string) => join(root, userId.replace(/[^\w-]/g, ''));

async function loadJson(userId: string, file: string): Promise<unknown> {
  try {
    return JSON.parse(await readFile(join(dirFor(userId), file), 'utf8'));
  } catch (error) {
    ignoreCaughtError(
      'load json in image options',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return null;
  }
}

async function saveJson(userId: string, file: string, value: unknown): Promise<void> {
  await mkdir(dirFor(userId), { recursive: true });
  await writeFile(join(dirFor(userId), file), JSON.stringify(value));
}

export async function loadToolOptions(userId: string): Promise<ToolOptionsState> {
  return normalizeToolOptionsState(await loadJson(userId, '_tool-options.json'));
}

export async function saveToolOptions(
  userId: string,
  state: unknown,
): Promise<{ state: ToolOptionsState; persisted: ToolOptionsState }> {
  const normalized = normalizeToolOptionsState(state);
  const persisted = diffToolOptions(normalized);
  await saveJson(userId, '_tool-options.json', persisted);
  return { state: normalized, persisted };
}

export async function loadPresetLibrary(userId: string): Promise<PresetLibrary> {
  return normalizePresetLibrary(await loadJson(userId, '_presets.json'));
}

export async function savePresetLibrary(userId: string, library: unknown): Promise<PresetLibrary> {
  const normalized = normalizePresetLibrary(library);
  await saveJson(userId, '_presets.json', normalized);
  return normalized;
}
