import type { RemoteServerRegistry } from '@dockflow/lib/remote-servers/remote-server-types';
import { REGISTRY_CHANGED_EVENT } from '@dockflow/plugin-remote/components/RemoteServerSwitcher';
import { loadRemoteServerRegistry } from '@dockflow/plugin-remote/functions/remote-servers/load-remote-server-registry';
import { saveRemoteServerRegistry } from '@dockflow/plugin-remote/functions/remote-servers/save-remote-server-registry';
import { useCallback, useEffect, useState } from 'react';

export function useRemoteServerRegistry() {
  const [registry, setRegistry] = useState<RemoteServerRegistry>(() => loadRemoteServerRegistry());
  useEffect(() => {
    const reload = () => setRegistry(loadRemoteServerRegistry());
    window.addEventListener(REGISTRY_CHANGED_EVENT, reload);
    window.addEventListener('storage', reload);
    return () => {
      window.removeEventListener(REGISTRY_CHANGED_EVENT, reload);
      window.removeEventListener('storage', reload);
    };
  }, []);
  const commit = useCallback((next: RemoteServerRegistry) => {
    setRegistry(next);
    saveRemoteServerRegistry(next);
    window.dispatchEvent(new Event(REGISTRY_CHANGED_EVENT));
  }, []);
  return { registry, commit };
}
