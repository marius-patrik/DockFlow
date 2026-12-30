import { SHELL_ARBITRARY_PX, SHELL_COLOUR_LITERAL } from './ratchets';

export function countShellLiterals(text: string): { colours: number; arbitraryPx: number } {
  let colours = 0;
  let arbitraryPx = 0;
  for (const line of text.split('\n')) {
    const trimmed = line.trimStart();
    if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) continue;
    if (line.includes('placeholder=')) continue;
    colours += line.match(SHELL_COLOUR_LITERAL)?.length ?? 0;
    arbitraryPx += line.match(SHELL_ARBITRARY_PX)?.length ?? 0;
  }
  return { colours, arbitraryPx };
}
