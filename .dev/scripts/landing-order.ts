import type { BranchForecast } from './merge-forecast';

/** Landing order: cleanest forecast first, then least behind. */
export function landingOrder(forecasts: BranchForecast[]): BranchForecast[] {
  return [...forecasts].sort(
    (x, y) => x.score - y.score || x.behind - y.behind || x.branch.localeCompare(y.branch),
  );
}
