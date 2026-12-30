import { MANAGE_HOSTS_EVENT } from '@dockflow/plugin-remote/components/HostSwitcher';
import { Monitor, Server, Settings2 } from 'lucide-react';
import {
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from '@/components/ui/dropdown-menu';
import { openPanel } from '@/lib/layout';
import { isShellElementVisible } from '@/lib/shell-layout';
import { useAppStore } from '@/store/app-store';
import { useHosts } from './HostSwitcher-use-hosts';

function openManageHostsDialog(): void {
  window.dispatchEvent(new CustomEvent(MANAGE_HOSTS_EVENT));
}

/**
 * Host selector inside the account menu (Dockflow layout default,
 * 2026-12-29). Hidden when the host-switcher shell element is
 * placed in a visible region instead — one selector, configurable
 * placement, never duplicated.
 */
export function AccountHostMenu() {
  const { t, session, list, setActive } = useHosts();
  const placedInBar = useAppStore((state) =>
    isShellElementVisible(state.shellLayout, 'host-switcher'),
  );
  if (!session || !list.data || placedInBar) return null;
  const active = list.data.hosts.find((host) => host.id === list.data.activeId);
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        {active?.kind === 'ssh' ? <Server className="size-4" /> : <Monitor className="size-4" />}
        {t('hosts.switch')}
        <span className="ms-auto text-xs text-muted-foreground">{active?.name ?? 'Local'}</span>
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent>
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
        <DropdownMenuItem onClick={() => openManageHostsDialog()}>
          <Settings2 />
          {t('hosts.manage')}
        </DropdownMenuItem>
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}
