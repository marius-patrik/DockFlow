export function likePattern(filter: string): string {
  return `%${filter.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_')}%`;
}
