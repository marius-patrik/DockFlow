import { MANAGE_HOSTS_EVENT } from '@dockflow/plugin-remote/components/HostSwitcher';
import { useEffect, useState } from 'react';
import { ManageHostsDialog } from './HostSwitcher-manage-hosts-dialog';
import { useHosts } from './HostSwitcher-use-hosts';

/**
 * App-level host for the manage-hosts dialog: the account-menu copy
 * unmounts when its dropdown closes, so the dialog state lives here
 * (mounted once in App) and menu items dispatch an event.
 */
export function ManageHostsHost() {
  const { session, list } = useHosts();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(MANAGE_HOSTS_EVENT, onOpen);
    return () => window.removeEventListener(MANAGE_HOSTS_EVENT, onOpen);
  }, []);
  if (!session || !list.data) return null;
  return <ManageHostsDialog open={open} onOpenChange={setOpen} hosts={list.data.hosts} />;
}
