import { toast } from '../components/ui/toast';
import { claimMilestone } from './claim-milestone';
import { fireMilestoneConfetti } from './fire-milestone-confetti';

/**
 * Celebratory success (UX §3 + §14): a small once-only toast for a
 * milestone (first commit, vault created, profile saved), with a
 * reduced-motion-safe confetti burst — confetti only ever fires here,
 * behind the once-only claim, so it marks genuine milestones only.
 * Returns true when the milestone fired; later occurrences stay with
 * the quiet confirmation.
 */
export function celebrateMilestone(input: {
  id: string;
  title: string;
  description?: string | undefined;
}): boolean {
  if (!claimMilestone(input.id)) return false;
  toast.add({
    type: 'success',
    title: input.title,
    ...(input.description ? { description: input.description } : {}),
  });
  fireMilestoneConfetti(input.id);
  return true;
}
