export function countCheckboxes(text: string): { done: number; open: number } {
  const done = text.match(/^[ \t]*- \[x\]/gm)?.length ?? 0;
  const open = text.match(/^[ \t]*- \[ \]/gm)?.length ?? 0;
  return { done, open };
}
