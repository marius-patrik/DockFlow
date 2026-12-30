import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  DocumentToolError,
  EXTENSIONS,
  MAX_INPUT_BYTES,
  MAX_OUTPUT_BYTES,
  PANDOC_TIMEOUT_MS,
  type PandocConvertOptions,
} from './document-tools';
import { runBinary } from './document-tools-run-binary';
import { pandocBin } from './pandoc-bin';

export async function pandocConvert(options: PandocConvertOptions): Promise<Buffer> {
  if (options.input.length > MAX_INPUT_BYTES) {
    throw new DocumentToolError('too-large', 'Input larger than 20 MB');
  }
  const dir = await mkdtemp(path.join(tmpdir(), 'dockflow-pandoc-'));
  try {
    const inputPath = path.join(dir, `input.${EXTENSIONS[options.from]}`);
    const outputPath = path.join(dir, `output.${EXTENSIONS[options.to]}`);
    await writeFile(inputPath, options.input);
    const args = [
      '--from',
      options.from,
      '--to',
      options.to,
      // Never fetch remote resources / include files from user content.
      '--sandbox',
      ...(options.standalone ? ['--standalone'] : []),
      '--output',
      outputPath,
      inputPath,
    ];
    await runBinary(pandocBin(), args, { cwd: dir, timeoutMs: PANDOC_TIMEOUT_MS });
    const output = await readFile(outputPath);
    if (output.length > MAX_OUTPUT_BYTES) {
      throw new DocumentToolError('too-large', 'Conversion output too large');
    }
    return output;
  } finally {
    await rm(dir, { recursive: true, force: true }).catch((error: unknown) => {
      ignoreCaughtError(
        'pandoc convert in document tools',
        error,
        'best-effort teardown; the primary outcome is already decided',
      );
    });
  }
}
