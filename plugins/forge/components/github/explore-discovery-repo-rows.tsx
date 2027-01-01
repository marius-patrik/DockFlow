import type { DiscoveryRepo, Navigate } from './explore';
import { RepositoryRow } from './repository-row';

export function DiscoveryRepoRows({
  items,
  navigate,
  empty,
}: {
  items: DiscoveryRepo[];
  navigate: Navigate;
  empty: string;
}) {
  if (!items.length) return <p className="px-3 py-2 text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-0.5 p-2">
      {items.map((repo) => (
        <RepositoryRow
          key={repo.id}
          fullName={repo.fullName}
          description={repo.description}
          language={repo.language}
          stars={repo.stars}
          forks={repo.forks}
          topics={repo.topics}
          onClick={() => navigate({ kind: 'repo', repo: repo.fullName, tab: 'overview' })}
        />
      ))}
    </div>
  );
}
