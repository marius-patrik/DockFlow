/** User templates are .dotx/.dotm files (Word custom template formats). */
export function isUserTemplateFile(name: string): boolean {
  return /\.(dotx|dotm)$/i.test(name.trim());
}
