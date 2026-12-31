import { tokensOf } from './music-performance-tokens-of';

export function addTokens(map: Map<string, number[]>, text: string, position: number): void {
  for (const token of new Set(tokensOf(text))) {
    const list = map.get(token);
    if (list) list.push(position);
    else map.set(token, [position]);
  }
}
