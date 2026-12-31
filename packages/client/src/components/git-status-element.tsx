import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, GitBranch } from '@/components/AnimatedIcon';
import { Tip } from '@/components/Tip';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import { openPanel } from '@/lib/layout';
import { useTRPC } from '@/lib/trpc';
import type { StatusElementProps } from './status-elements';
import { statusButtonClass } from './status-elements-status-button-class';

/** Branch name + sync counts; click opens the branch picker. */
export function GitStatusElement({ region }: StatusElementProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const gitStatus = useQuery({
    ...trpc.git.status.queryOptions(),
    enabled: Boolean(session),
  });
  const branches = useQuery({
    ...trpc.git.branches.queryOptions(),
    enabled: Boolean(session),
  });
  const invalidateGit = async () => {
    await queryClient.invalidateQueries(trpc.git.status.queryFilter());
    await queryClient.invalidateQueries(trpc.git.branches.queryFilter());
  };
  const onError = (error: { message: string }) =>
    toast.add({ title: 'Branch switch failed', description: error.message, type: 'error' });
  const checkout = useMutation(
    trpc.git.checkout.mutationOptions({
      onSuccess: async (data) => {
        toast.add({ title: `Switched to ${data.branch}` });
        await invalidateGit();
      },
      onError,
    }),
  );
  const createBranch = useMutation(
    trpc.git.createBranch.mutationOptions({
      onSuccess: async (data) => {
        toast.add({ title: `Switched to ${data.branch}` });
        await invalidateGit();
      },
      onError,
    }),
  );
  const dirty = gitStatus.data
    ? gitStatus.data.staged.length +
      gitStatus.data.unstaged.length +
      gitStatus.data.untracked.length
    : 0;
  const localBranches = (branches.data?.branches ?? []).filter((branch) => !branch.remote);
  const remoteBranches = (branches.data?.branches ?? []).filter((branch) => branch.remote);
  const switchTo = (name: string, remote: boolean) => {
    if (!remote) {
      checkout.mutate({ branch: name });
      return;
    }
    // Remote branch: check out the local namesake, creating a tracking
    // branch from the remote when none exists yet (VS Code behaviour).
    const localName = name.includes('/') ? name.slice(name.indexOf('/') + 1) : name;
    if (localBranches.some((branch) => branch.name === localName)) {
      checkout.mutate({ branch: localName });
    } else {
      createBranch.mutate({ name: localName, from: name });
    }
  };
  return (
    <DropdownMenu>
      <Tip content="Checkout branch">
        <DropdownMenuTrigger
          render={
            <Button
              variant="plain"
              size="none"
              type="button"
              className={`${statusButtonClass(region)} max-shell:[&>span]:hidden`}
            />
          }
        >
          <GitBranch className="size-3.5 shrink-0" />
          {gitStatus.data?.isRepo ? (
            <>
              <span className="font-medium text-foreground">{gitStatus.data.branch}</span>
              {gitStatus.data.ahead > 0 ? (
                <span className="flex items-center">
                  <ArrowUp className="size-3" />
                  {gitStatus.data.ahead}
                </span>
              ) : null}
              {gitStatus.data.behind > 0 ? (
                <span className="flex items-center">
                  <ArrowDown className="size-3" />
                  {gitStatus.data.behind}
                </span>
              ) : null}
              {dirty > 0 ? <Badge variant="secondary">{dirty} changed</Badge> : <span>clean</span>}
            </>
          ) : (
            <span>{session ? 'no repository' : 'sign in for git'}</span>
          )}
        </DropdownMenuTrigger>
      </Tip>
      <DropdownMenuContent side={region === 'statusbar' ? 'top' : 'bottom'} align="start">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Checkout branch</DropdownMenuLabel>
          {localBranches.length === 0 && remoteBranches.length === 0 ? (
            <DropdownMenuItem disabled>No branches</DropdownMenuItem>
          ) : null}
          {localBranches.map((branch) => (
            <DropdownMenuCheckboxItem
              key={`local-${branch.name}`}
              checked={branch.current}
              disabled={branch.current}
              onClick={() => branch.name && switchTo(branch.name, false)}
            >
              {branch.name}
            </DropdownMenuCheckboxItem>
          ))}
          {remoteBranches.length > 0 ? <DropdownMenuSeparator /> : null}
          {remoteBranches.map((branch) => (
            <DropdownMenuItem
              key={`remote-${branch.name}`}
              onClick={() => branch.name && switchTo(branch.name, true)}
            >
              {branch.name}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => openPanel('git')}>Open Source Control</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
