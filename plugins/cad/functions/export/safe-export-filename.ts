export function safeExportFilename(name: string, extension: string): string {
  const base =
    name
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\w.-]+/g, '_')
      .replace(/^[._]+|[._]+$/g, '')
      .slice(0, 120) || 'cad-export';
  return `${base}.${extension.replace(/^\./, '')}`;
}
