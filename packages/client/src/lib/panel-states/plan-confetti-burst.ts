import { motionAllowsAnimation } from '@/lib/motion-preference/motion-allows-animation';
import type { MotionPreference } from '@/lib/motion-preference/resolve-motion-preference';

/**
 * Milestone confetti plan (UX §14): confetti only for genuine
 * milestones — the once-only claim in claim-milestone.ts is the gate,
 * so this plan is built at most once per milestone id. Particles are
 * seeded from the milestone id, so a burst is deterministic and
 * testable; colours are theme tokens, so every profile celebrates in
 * its own palette. Reduced/off motion never fires: the toast alone
 * carries the moment.
 */
export interface ConfettiParticle {
  /** Horizontal start, percent of viewport width. */
  leftPercent: number;
  /** Horizontal drift over the fall, px. */
  driftPx: number;
  delayMs: number;
  durationMs: number;
  rotationDeg: number;
  sizePx: number;
  color: string;
}

const COLORS = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
  'var(--primary)',
  'var(--success)',
] as const;

export const CONFETTI_PARTICLE_COUNT = 36;

export function shouldFireConfetti(preference: MotionPreference): boolean {
  return motionAllowsAnimation(preference);
}

function seedFrom(id: string): number {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function planConfettiBurst(milestoneId: string): ConfettiParticle[] {
  let state = seedFrom(milestoneId) || 1;
  const next = (): number => {
    // xorshift32: small, deterministic, good enough for confetti.
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  };
  return Array.from({ length: CONFETTI_PARTICLE_COUNT }, (_, i) => ({
    leftPercent: 8 + next() * 84,
    driftPx: Math.round((next() - 0.5) * 240),
    delayMs: Math.round(next() * 250),
    durationMs: Math.round(1600 + next() * 1200),
    rotationDeg: Math.round((next() - 0.5) * 720),
    sizePx: Math.round(6 + next() * 6),
    color: COLORS[i % COLORS.length] ?? COLORS[0],
  }));
}
