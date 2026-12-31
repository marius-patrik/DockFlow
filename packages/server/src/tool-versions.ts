import { tmpdir } from 'node:os';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { runBinary } from './document-tools-run-binary';
import { pandocBin } from './pandoc-bin';
import { typstBin } from './typst-bin';

export async function toolVersions(): Promise<{ pandoc: string | null; typst: string | null }> {
  const version = async (bin: string): Promise<string | null> => {
    try {
      const { stdout } = await runBinary(bin, ['--version'], {
        cwd: tmpdir(),
        timeoutMs: 10_000,
      });
      return stdout.toString('utf8').split('\n')[0]?.trim() || null;
    } catch (error) {
      ignoreCaughtError(
        'version in document tools',
        error,
        'absent tool is the expected probe outcome',
      );
      return null;
    }
  };
  const [pandoc, typst] = await Promise.all([version(pandocBin()), version(typstBin())]);
  return { pandoc, typst };
}
