import { type ImageSequencePlan, SEQUENCE_NAME } from './video-containers';

export function imageSequencePlan(names: string[], fps?: number): ImageSequencePlan {
  const rate = Number.isFinite(fps) ? Math.min(120, Math.max(1, Math.round(fps as number))) : 24;
  const fail = (error: string): ImageSequencePlan => ({
    ok: false,
    pattern: null,
    startNumber: null,
    frameCount: 0,
    gaps: [],
    duplicates: [],
    fps: rate,
    durationSec: 0,
    error,
  });
  const frames = names
    .map((name) => name.trim())
    .filter(Boolean)
    .map((name) => {
      const base = name.split(/[\\/]/).pop() ?? name;
      const match = base.match(SEQUENCE_NAME);
      return match
        ? {
            prefix: match[1] ?? '',
            digits: (match[2] ?? '').length,
            number: Number(match[2]),
            suffix: (match[3] ?? '').toLowerCase(),
          }
        : null;
    });
  if (frames.length < 2 || frames.some((frame) => frame === null))
    return fail('An image sequence needs at least two numbered frame files.');
  const parsed = frames as NonNullable<(typeof frames)[number]>[];
  const first = parsed[0] as (typeof parsed)[number];
  if (!parsed.every((frame) => frame.prefix === first.prefix && frame.suffix === first.suffix))
    return fail('All frames must share one prefix and extension.');
  const numbers = parsed.map((frame) => frame.number).sort((a, b) => a - b);
  const unique = [...new Set(numbers)];
  const duplicates = unique.filter(
    (number) => numbers.indexOf(number) !== numbers.lastIndexOf(number),
  );
  const gaps: number[] = [];
  for (let n = (unique[0] ?? 0) + 1; n < (unique[unique.length - 1] ?? 0); n++)
    if (!unique.includes(n)) gaps.push(n);
  return {
    ok: true,
    pattern: `${first.prefix}%0${first.digits}d${first.suffix}`,
    startNumber: unique[0] ?? null,
    frameCount: unique.length,
    gaps,
    duplicates,
    fps: rate,
    durationSec: Math.round((unique.length / rate) * 1000) / 1000,
    error: null,
  };
}
