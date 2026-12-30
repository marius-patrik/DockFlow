import { toolsBin } from './document-tools-tools-bin';

export function typstBin(): string {
  const target =
    process.platform === 'win32'
      ? 'typst-x86_64-pc-windows-msvc'
      : 'typst-x86_64-unknown-linux-musl';
  return toolsBin(process.env.TYPST_BIN, [target, 'typst']);
}
