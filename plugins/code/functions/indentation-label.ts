export function indentationLabel(tabSize: number, insertSpaces = true): string {
  return insertSpaces ? `Spaces: ${tabSize}` : `Tab Size: ${tabSize}`;
}
