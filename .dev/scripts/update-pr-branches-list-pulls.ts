import type { ApiPull } from './update-pr-branches';
import { api } from './update-pr-branches-api';

export async function listPulls(base: string): Promise<ApiPull[]> {
  const pulls: ApiPull[] = [];
  for (let page = 1; ; page++) {
    const res = await api(
      `/pulls?state=open&base=${encodeURIComponent(base)}&per_page=100&page=${page}`,
    );
    if (!res.ok) throw new Error(`list PRs base=${base}: ${res.status}`);
    const batch = (await res.json()) as ApiPull[];
    pulls.push(...batch);
    if (batch.length < 100) return pulls;
  }
}
