export type Allocation = { label: string; value: number };
export type Transfer = { from: number; to: number; count: number };
export type Exchange = { before: number[]; after: number[]; moves: Transfer[] };

export const clamp = (x: number, max = 1) => Math.max(0, Math.min(max, x));

export function exchange(before: number[], moves: Transfer[]): Exchange {
  const after = before.slice();
  for (const { from, to, count } of moves) {
    after[from] -= count;
    after[to] += count;
  }
  return { before, after, moves };
}

// Give the remainder to columns already above the floor. This minimises the number of units moved.
// Match surpluses to gaps in horizontal order to keep the total distance travelled small.
export function distribute(values: number[]): Exchange {
  const total = values.reduce((sum, value) => sum + value, 0);
  const floor = Math.floor(total / (values.length || 1));
  const extra = total - floor * values.length;
  const ranking = values.map((_, i) => i).sort((a, b) => values[b] - values[a]);
  const delta = values.map((v) => v - floor);
  for (let i = 0; i < extra; i++) delta[ranking[i]]--;
  const moves: Transfer[] = [];
  let to = 0;
  delta.forEach((amount, from) => {
    while (amount > 0) {
      while (delta[to] >= 0) to++;
      const count = Math.min(amount, -delta[to]);
      moves.push({ from, to, count });
      delta[to] += count;
      amount -= count;
    }
  });
  return exchange(values, moves);
}

export function ceiling(values: number[]) {
  const peak = Math.max(1, ...values);
  const unit = 10 ** Math.floor(Math.log10(peak));
  return Math.ceil(peak / unit) * unit;
}

export function pickup(value: number, y: number, height: number, max: number) {
  const row = Math.floor((1 - y / height) * max);
  return Math.min(value, Math.max(1, value - row));
}

export type Frame = {
  plan: Exchange;
  // 0 is the source, 1 holds the threads open, 2 is the destination.
  phase: number;
  hand?: { x: number; y: number; grip: number } | undefined;
  max: number;
  hover?: { index: number; count: number } | undefined;
};
