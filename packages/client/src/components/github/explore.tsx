import type { GitHubRoute } from '@/lib/github-route';

export type Navigate = (route: GitHubRoute) => void;

export interface DiscoveryRepo {
  id: number;
  fullName: string;
  description: string | null;
  language: string | null;
  stars: number;
  forks: number;
  topics: string[];
}
