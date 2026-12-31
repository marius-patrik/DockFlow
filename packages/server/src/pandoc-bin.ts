import { PANDOC_VERSION } from './document-tools';
import { toolsBin } from './document-tools-tools-bin';

export function pandocBin(): string {
  // Windows zip lays out pandoc-<version>/pandoc.exe (no bin/).
  const parts =
    process.platform === 'win32'
      ? [`pandoc-${PANDOC_VERSION}`, 'pandoc']
      : [`pandoc-${PANDOC_VERSION}`, 'bin', 'pandoc'];
  return toolsBin(process.env.PANDOC_BIN, parts);
}
