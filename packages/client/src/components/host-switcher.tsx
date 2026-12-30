import { ChevronDown, Monitor, Server, Settings2 } from 'lucide-react';
import { useState } from 'react';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { openPanel } from '@/lib/layout';
import { ManageHostsDialog } from './HostSwitcher-manage-hosts-dialog';
import { useHosts } from './HostSwitcher-use-hosts';

export function HostSwitcher() {
  const { t, session, list, setActive } = useHosts();
  const [manageOpen, setManageOpen] = useState(false);
  if (!session || !list.data) return null;
  const active = list.data.hosts.find((host) => host.id === list.data.activeId);
  return (
    <>
      <DropdownMenu>
        <Tip content={t('hosts.switch')}>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="sm"
                className="h-(--chrome-element-height) gap-1 px-1.5"
                data-status-segment={active?.kind === 'ssh' ? 'remote' : undefined}
                aria-label={t('hosts.switch')}
              />
            }
          >
            {active?.kind === 'ssh' ? (
              <Server className="size-3.5" />
            ) : (
              <Monitor className="size-3.5" />
            )}
            <span>{active?.name ?? 'Local'}</span>
            <ChevronDown className="size-3.5 text-muted-foreground" />
          </DropdownMenuTrigger>
        </Tip>
        <DropdownMenuContent align="start">
          <DropdownMenuRadioGroup
            value={String(list.data.activeId)}
            onValueChange={(value) =>
              setActive.mutate({ hostId: value === 'local' ? 'local' : Number(value) })
            }
          >
            {list.data.hosts.map((host) => (
              <DropdownMenuRadioItem key={String(host.id)} value={String(host.id)}>
                {host.kind === 'ssh' ? <Server /> : <Monitor />}
                {host.name}
                {host.hostname ? (
                  <span className="text-muted-foreground">
                    {host.username ? `${host.username}@` : ''}
                    {host.hostname}
                  </span>
                ) : null}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => openPanel('remote')}>
            <Settings2 />
            {t('remote.title')}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setManageOpen(true)}>
            <Settings2 />
            {t('hosts.manage')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ManageHostsDialog open={manageOpen} onOpenChange={setManageOpen} hosts={list.data.hosts} />
    </>
  );
}
