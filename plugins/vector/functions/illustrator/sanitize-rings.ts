import type { Ring } from './pathfinder';
import { sanitizeRing } from './sanitize-ring';

export const sanitizeRings = (rings: Ring[], epsilon = 1e-9): Ring[] =>
  rings.map((ring) => sanitizeRing(ring, epsilon)).filter((ring) => ring.length >= 3);
