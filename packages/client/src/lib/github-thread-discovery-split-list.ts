import { unquote } from './github-thread-discovery-unquote';

export function splitList(value: string): string[] {
  return value
    .replace(/^\[|\]$/g, '')
    .split(',')
    .map((item) => unquote(item))
    .filter(Boolean);
}
