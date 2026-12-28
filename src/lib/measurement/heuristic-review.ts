/** Heuristic review record (§23): Nielsen 10, dated, findings as boxes. */
export interface HeuristicReview {
  date: string;
  reviewer: string;
  findings: Array<{ heuristic: number; box: string }>;
}

export function validateHeuristicReview(review: HeuristicReview): string[] {
  const errors: string[] = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(review.date)) errors.push('date must be YYYY-MM-DD');
  if (!review.reviewer.trim()) errors.push('reviewer is required');
  for (const f of review.findings) {
    if (f.heuristic < 1 || f.heuristic > 10)
      errors.push(`heuristic ${f.heuristic} outside Nielsen 1–10`);
    if (!f.box.trim()) errors.push('every finding becomes a checklist box');
  }
  return errors;
}
