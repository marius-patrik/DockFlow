export function isMacroEnabledFormat(fileName: string): boolean {
  return /\.(docm|dotm)$/i.test(fileName);
}
