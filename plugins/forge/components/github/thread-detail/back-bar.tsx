import { Button } from '@dockflow/lib/components/ui/button';
import type { GitHubRoute } from '@dockflow/lib/github-route';
import { ArrowLeft } from 'lucide-react';

export function BackBar({
  fullName,
  tab,
  navigate,
  children,
}: {
  fullName: string;
  tab: 'issues' | 'pulls' | 'files';
  navigate: (route: GitHubRoute) => void;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2 px-3 pt-3 text-xs">
      <Button
        size="sm"
        variant="ghost"
        className="h-7 px-1.5"
        onClick={() => navigate({ kind: 'repo', repo: fullName, tab })}
      >
        <ArrowLeft className="size-3.5" /> {fullName}
      </Button>
      {children}
    </div>
  );
}
