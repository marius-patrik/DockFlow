export interface GithubRepoSummary {
  fullName: string;
  private: boolean;
  description: string | null;
  language: string | null;
  stars: number;
  updatedAt: string | null;
  cloned: boolean;
}

export function summariseGithubRepo(
  repo: {
    full_name: string;
    private: boolean;
    description: string | null;
    language: string | null;
    stargazers_count: number;
    updated_at: string | null;
  },
  clonedFullNames: Set<string>,
): GithubRepoSummary {
  return {
    fullName: repo.full_name,
    private: repo.private,
    description: repo.description,
    language: repo.language,
    stars: repo.stargazers_count,
    updatedAt: repo.updated_at,
    cloned: clonedFullNames.has(repo.full_name.toLowerCase()),
  };
}
