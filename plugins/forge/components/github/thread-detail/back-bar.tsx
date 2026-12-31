import { Button } from '@dockflow/lib/components/ui/button';
import { ArrowLeft } from 'lucide-react';
import type { GitHubRoute } from '../../../functions/github-route';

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
