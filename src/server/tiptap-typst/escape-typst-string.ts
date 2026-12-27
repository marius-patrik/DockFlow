export function escapeTypstString(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}
