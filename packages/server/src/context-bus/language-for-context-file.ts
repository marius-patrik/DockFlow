export function languageForContextFile(filePath: string): string {
  const ext = filePath.split('.').pop()?.toLowerCase() ?? '';
  const map: Record<string, string> = {
    ts: 'typescript',
    tsx: 'tsx',
    js: 'javascript',
    jsx: 'jsx',
    md: 'markdown',
    json: 'json',
    py: 'python',
    rs: 'rust',
    sql: 'sql',
    sh: 'bash',
    css: 'css',
    html: 'html',
  };
  return map[ext] ?? ext;
}
