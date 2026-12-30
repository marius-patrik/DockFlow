import { ENTITIES, type PasteRun } from './clipboard-paste';

/** Bold/italic/underline runs from simple inline HTML. */
export function htmlToRuns(html: string): PasteRun[] {
  const runs: PasteRun[] = [];
  const stack: { bold: boolean; italic: boolean; underline: boolean }[] = [
    { bold: false, italic: false, underline: false },
  ];
  const parts = html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .split(/(<[^>]+>)/g)
    .filter(Boolean);
  for (const part of parts) {
    const tag = part.match(/^<\/?([a-z0-9]+)/i)?.[1]?.toLowerCase();
    if (tag) {
      const closing = part.startsWith('</');
      const top = { ...(stack[stack.length - 1] as (typeof stack)[number]) };
      if (tag === 'b' || tag === 'strong') top.bold = !closing;
      if (tag === 'i' || tag === 'em') top.italic = !closing;
      if (tag === 'u') top.underline = !closing;
      if (tag === 'br' && !closing) runs.push({ text: '\n' });
      if (['b', 'strong', 'i', 'em', 'u'].includes(tag)) {
        if (closing) stack.pop();
        else stack.push(top);
      }
      continue;
    }
    const text = part.replace(/&(#\d+|[a-z]+);/gi, (_m, body: string) =>
      body.startsWith('#')
        ? String.fromCodePoint(Number(body.slice(1)) || 32)
        : (ENTITIES[body.toLowerCase()] ?? `&${body};`),
    );
    if (!text) continue;
    const marks = stack[stack.length - 1] as (typeof stack)[number];
    runs.push({
      text,
      ...(marks.bold ? { bold: true } : {}),
      ...(marks.italic ? { italic: true } : {}),
      ...(marks.underline ? { underline: true } : {}),
    });
  }
  return runs;
}
