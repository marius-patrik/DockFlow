export function detectDiagramType(code: string): string {
  for (const rawLine of code.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('%%') || line === '---') continue;
    const word = /^[A-Za-z][\w-]*/.exec(line)?.[0] ?? '';
    if (word === 'title' || word === 'config') continue;
    return word;
  }
  return '';
}
