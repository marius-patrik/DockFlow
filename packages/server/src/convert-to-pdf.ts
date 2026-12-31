import type { PandocFormat, TypstCompileResult } from './document-tools';
import { pandocConvert } from './pandoc-convert';
import { typstCompile } from './typst-compile';

/** Any pandoc-readable format -> PDF, via pandoc typst writer + typst. */
export async function convertToPdf(from: PandocFormat, input: Buffer): Promise<TypstCompileResult> {
  if (from === 'typst') return typstCompile(input.toString('utf8'));
  // Not standalone: pandoc's typst template needs metadata variables
  // (font etc.) and fails without them; we supply our own preamble.
  const typst = await pandocConvert({ from, to: 'typst', input });
  const preamble =
    '#set page(paper: "a4", margin: 2.5cm, numbering: "1")\n' +
    '#set text(font: "DejaVu Serif", size: 11pt)\n#set par(justify: true)\n\n';
  return typstCompile(preamble + typst.toString('utf8'));
}
