export function stem(name: string): string {
  return name.replace(/\.[^.]+$/, '');
}
