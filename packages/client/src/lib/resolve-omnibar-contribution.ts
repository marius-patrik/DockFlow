import { type ActiveOmnibarContribution, registrations } from './omnibar';

function matcherScore(matcher: string, activePanelId: string): number {
  if (matcher === activePanelId) return 1000 + matcher.length;
  if (matcher.endsWith(':') && activePanelId.startsWith(matcher)) return matcher.length;
  return -1;
}

/** Winning contribution for a panel id, resolved fresh (latest closures). */
export function resolveOmnibarContribution(
  activePanelId: string | null,
): ActiveOmnibarContribution | null {
  if (!activePanelId) return null;
  let best: (ActiveOmnibarContribution & { score: number; seq: number }) | null = null;
  for (const [registrationKey, registration] of registrations) {
    for (const matcher of registration.matchers) {
      const score = matcherScore(matcher, activePanelId);
      if (score < 0) continue;
      if (!best || score > best.score || (score === best.score && registration.seq > best.seq)) {
        best = {
          contribution: registration.contribution,
          activePanelId,
          matcher,
          registrationKey,
          score,
          seq: registration.seq,
        };
      }
    }
  }
  if (!best) return null;
  const { score: _score, seq: _seq, ...resolved } = best;
  return resolved;
}
