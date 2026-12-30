export function macroEnabledContentType(fileName: string): string | null {
  if (/\.docm$/i.test(fileName)) {
    return 'application/vnd.ms-word.document.macroEnabled.12';
  }
  if (/\.dotm$/i.test(fileName)) {
    return 'application/vnd.ms-word.template.macroEnabled.12';
  }
  return null;
}
