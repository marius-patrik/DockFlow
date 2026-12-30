import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  DocumentToolError,
  MAX_INPUT_BYTES,
  MAX_OUTPUT_BYTES,
  TYPST_TIMEOUT_MS,
  type TypstCompileResult,
} from './document-tools';
import { runBinary } from './document-tools-run-binary';
import { typstBin } from './typst-bin';

export async function typstCompile(source: string): Promise<TypstCompileResult> {
  if (Buffer.byteLength(source, 'utf8') > MAX_INPUT_BYTES) {
    throw new DocumentToolError('too-large', 'Typst source larger than 20 MB');
  }
  const dir = await mkdtemp(path.join(tmpdir(), 'dockflow-typst-'));
  try {
    const inputPath = path.join(dir, 'main.typ');
    const outputPath = path.join(dir, 'main.pdf');
    await writeFile(inputPath, source, 'utf8');
    const { stderr } = await runBinary(
      typstBin(),
      ['compile', '--root', dir, inputPath, outputPath],
      { cwd: dir, timeoutMs: TYPST_TIMEOUT_MS },
    );
    const pdf = await readFile(outputPath);
    if (pdf.length > MAX_OUTPUT_BYTES) {
      throw new DocumentToolError('too-large', 'Compiled PDF too large');
    }
    return { pdf, warnings: stderr.trim().slice(0, 4000) };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch((error: unknown) => {
      ignoreCaughtError(
        'typst compile in document tools',
        error,
        'best-effort teardown; the primary outcome is already decided',
      );
    });
  }
}
