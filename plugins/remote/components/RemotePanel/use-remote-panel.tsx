/** Extracted from ../RemotePanel.tsx (ratchet split): remote/Tailscale status, peers and actions hook. Behavior preserved verbatim. */

import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { toast } from '@dockflow/lib/components/ui/toast';
import type { HostAuthMethod, HostInfo } from '@dockflow/lib/host-types';
import { useToolbarContributions } from '@dockflow/lib/toolbar';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { fetchAllHostPages } from '@/lib/fetch-all-host-pages';
import type { HostAuthMethod, HostInfo } from '@/lib/host-types';
import { openPanel } from '@/lib/layout';
import { useToolbarContributions } from '@/lib/toolbar';
import { useTRPC, useTRPCClient } from '@/lib/trpc';

export function useRemotePanel() {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const client = useTRPCClient();
import { REMOTE_SERVE_TARGET_PORT } from '../../functions/tailscale/remote-login-serve-verification';
import { getRemoteHost } from '../remote-host/get-remote-host';
  const trpc = getRemoteHost().useRemoteApi();
  const queryClient = useQueryClient();
  const { data: session } = getRemoteHost().useSession();
  const [authKey, setAuthKey] = useState('');
  const [hostname, setHostname] = useState('dockflow');
  const [qr, setQr] = useState<string | null>(null);
  const [hostName, setHostName] = useState('');
  const [hostAddress, setHostAddress] = useState('');
  const [hostUser, setHostUser] = useState('');
  const [hostPort, setHostPort] = useState('22');
  const [hostAuth, setHostAuth] = useState<HostAuthMethod>('agent');
  const [hostCredentialItem, setHostCredentialItem] = useState('');
  const vaultItems = getRemoteHost().useVaultStore((state) => state.items);
  const vaultStatus = getRemoteHost().useVaultStore((state) => state.status);
  const [netcheck, setNetcheck] = useState<string | null>(null);
  const [taildropTarget, setTaildropTarget] = useState('');
  const [routesText, setRoutesText] = useState<string | null>(null);
  const [dnsText, setDnsText] = useState<string | null>(null);
  const [serveHttpsPort, setServeHttpsPort] = useState('8443');
  const [serveTargetPort, setServeTargetPort] = useState(String(REMOTE_SERVE_TARGET_PORT));
  const [servePath, setServePath] = useState('/');
  const [lockText, setLockText] = useState<string | null>(null);
  const [updateAvailable, setUpdateAvailable] = useState(false);

  const status = useQuery({
    ...trpc.remote.tailscaleStatus.queryOptions(),
    enabled: Boolean(session),
    refetchInterval: 10_000,
  });
  const hosts = useQuery({
    queryKey: trpc.hosts.list.queryKey(),
    queryFn: () =>
      fetchAllHostPages((cursor) =>
        client.hosts.list.query({ limit: 200, ...(cursor ? { cursor } : {}) }),
      ),
    enabled: Boolean(session),
  });
  const invalidate = () => {
    fireAndForget(
      'invalidate remote queries',
      queryClient.invalidateQueries(trpc.remote.pathFilter()),
    );
    fireAndForget(
      'invalidate hosts queries',
      queryClient.invalidateQueries(trpc.hosts.pathFilter()),
    );
  };
  const onError = (error: { message: string }) => toast.add({ title: error.message });
  const install = useMutation(
    trpc.remote.tailscaleInstall.mutationOptions({ onSuccess: invalidate, onError }),
  );
  const login = useMutation(
    trpc.remote.tailscaleLoginUrl.mutationOptions({
      onSuccess: (data) => {
        invalidate();
        if (data.authUrl) window.open(data.authUrl, '_blank', 'noopener');
      },
      onError,
    }),
  );
  const up = useMutation(
    trpc.remote.tailscaleUp.mutationOptions({
      onSuccess: () => {
        setAuthKey('');
        invalidate();
      },
      onError,
    }),
  );
  const down = useMutation(
    trpc.remote.tailscaleDown.mutationOptions({ onSuccess: invalidate, onError }),
  );
  const logout = useMutation(
    trpc.remote.tailscaleLogout.mutationOptions({ onSuccess: invalidate, onError }),
  );
  const serve = useMutation(
    trpc.remote.tailscaleServe.mutationOptions({ onSuccess: invalidate, onError }),
  );
  const funnel = useMutation(
    trpc.remote.tailscaleFunnel.mutationOptions({ onSuccess: invalidate, onError }),
  );
  const ping = useMutation(
    trpc.remote.tailscalePing.mutationOptions({
      onSuccess: (data) => toast.add({ title: data.output.split('\n')[0] || t('remote.pingDone') }),
      onError,
    }),
  );
  const exitNode = useMutation(
    trpc.remote.tailscaleSetExitNode.mutationOptions({ onSuccess: invalidate, onError }),
  );
  const prefs = useMutation(
    trpc.remote.tailscalePrefs.mutationOptions({ onSuccess: invalidate, onError }),
  );
  const peerHost = useMutation(
    trpc.remote.peerToSshHost.mutationOptions({
      onSuccess: () => {
        invalidate();
        toast.add({ title: t('remote.peerAdded') });
      },
      onError,
    }),
  );
  const netcheckMut = useMutation(
    trpc.remote.tailscaleNetcheck.mutationOptions({
      onSuccess: (d) =>
        setNetcheck(
          [
            d.report.nearestDerp ? `DERP ${d.report.nearestDerp}` : '',
            d.report.udp === null ? '' : `UDP ${d.report.udp}`,
            d.report.derpLatencyMs
              .slice(0, 3)
              .map((r) => `${r.region} ${r.latencyMs}ms`)
              .join(' · '),
          ]
            .filter(Boolean)
            .join(' — ') ||
            (d.report.raw.split('\n')[0] ?? ''),
        ),
      onError,
    }),
  );
  const taildropReceive = useMutation(
    trpc.remote.taildropReceive.mutationOptions({
      onSuccess: (d) =>
        toast.add({
          title: d.received.length
            ? d.received.map((f) => f.name).join(', ')
            : t('remote.taildropNone'),
        }),
      onError,
    }),
  );
  const taildropSend = useMutation(
    trpc.remote.taildropSend.mutationOptions({
      onSuccess: () => toast.add({ title: t('remote.taildropSent') }),
      onError,
    }),
  );
  const setRoutes = useMutation(
    trpc.remote.tailscaleSetRoutes.mutationOptions({ onSuccess: invalidate, onError }),
  );
  const advertiseExit = useMutation(
    trpc.remote.tailscaleAdvertiseExitNode.mutationOptions({ onSuccess: invalidate, onError }),
  );
  const dnsStatus = useMutation(
    trpc.remote.tailscaleDnsStatus.mutationOptions({
      onSuccess: (d) =>
        setDnsText(
          [
            d.dns.magicDns === null ? '' : `MagicDNS ${d.dns.magicDns}`,
            d.dns.resolvers.length ? d.dns.resolvers.join(', ') : '',
            ...d.dns.splitDns.map((r) => `${r.domain} -> ${r.resolvers.join(', ')}`),
          ]
            .filter(Boolean)
            .join(' · ') ||
            (d.dns.raw.split('\n')[0] ?? ''),
        ),
      onError,
    }),
  );
  const serveMapping = useMutation(
    trpc.remote.tailscaleServeMapping.mutationOptions({ onSuccess: invalidate, onError }),
  );
  const accounts = useQuery({
    ...trpc.remote.tailscaleAccounts.queryOptions(),
    enabled: Boolean(session) && Boolean(status.data?.loggedIn),
  });
  const switchAccount = useMutation(
    trpc.remote.tailscaleSwitchAccount.mutationOptions({ onSuccess: invalidate, onError }),
  );
  const lockStatus = useMutation(
    trpc.remote.tailscaleLockStatus.mutationOptions({
      onSuccess: (d) =>
        setLockText(
          [
            d.lock.enabled === null
              ? t('remote.lockUnknown')
              : d.lock.enabled
                ? t('remote.lockEnabled')
                : t('remote.lockDisabled'),
            d.lock.needsSignature ? t('remote.lockNeedsSignature') : '',
          ]
            .filter(Boolean)
            .join(' · '),
        ),
      onError,
    }),
  );
  const bugReport = useMutation(
    trpc.remote.tailscaleBugReport.mutationOptions({
      onSuccess: (d) => {
        if (d.id) navigator.clipboard.writeText(d.id);
        toast.add({ title: d.id ? `${t('remote.bugReportCopied')}: ${d.id}` : d.output });
      },
      onError,
    }),
  );
  const updateCheck = useMutation(
    trpc.remote.tailscaleUpdateCheck.mutationOptions({
      onSuccess: (d) => {
        setUpdateAvailable(d.updateAvailable === true);
        toast.add({
          title:
            d.updateAvailable === true
              ? `${t('remote.updateAvailable')}: ${d.currentVersion ?? '?'} -> ${d.latestVersion ?? '?'}`
              : d.updateAvailable === false
                ? `${t('remote.upToDate')}${d.latestVersion ? `: ${d.latestVersion}` : ''}`
                : d.output || t('remote.updateUnknown'),
        });
      },
      onError,
    }),
  );
  const updateApply = useMutation(
    trpc.remote.tailscaleUpdateApply.mutationOptions({
      onSuccess: (d) => {
        setUpdateAvailable(false);
        invalidate();
        toast.add({
          title: `${t('remote.updateApplied')}${d.version ? `: ${d.version}` : ''}`,
        });
      },
      onError,
    }),
  );
  const whois = useMutation(
    trpc.remote.tailscaleWhois.mutationOptions({
      onSuccess: (d) =>
        toast.add({
          title: [d.nodeName, d.user, d.os, d.addresses.join(', ')].filter(Boolean).join(' · '),
        }),
      onError,
    }),
  );
  const setActive = useMutation(
    trpc.hosts.setActive.mutationOptions({
      onSuccess: () => {
        invalidate();
        fireAndForget('invalidate queries', queryClient.invalidateQueries());
      },
      onError,
    }),
  );
  const createHost = useMutation(
    trpc.hosts.create.mutationOptions({
      onSuccess: () => {
        setHostName('');
        setHostAddress('');
        setHostUser('');
        invalidate();
      },
      onError,
    }),
  );
  const deleteHost = useMutation(
    trpc.hosts.delete.mutationOptions({ onSuccess: invalidate, onError }),
  );
  const testHost = useMutation(
    trpc.hosts.test.mutationOptions({
      onSuccess: (data) =>
        toast.add({
          title: data.ok ? `${data.latencyMs} ms — ${data.output}` : (data.error ?? 'Failed'),
        }),
      onError,
    }),
  );

  const setCredential = useMutation(trpc.hosts.setCredential.mutationOptions({ onError }));
  const connectShell = async (host: HostInfo) => {
    if (typeof host.id !== 'number') return;
    if (host.authMethod === 'keychain-key' || host.authMethod === 'keychain-password') {
      const item = vaultItems.find((i) => i.record.id === host.credentialItemId);
      if (!item) {
        toast.add({ title: t('hosts.unlockKeychain') });
        return;
      }
      const payload = item.payload as { secret?: string; password?: string; passphrase?: string };
      await setCredential.mutateAsync({
        hostId: host.id,
        kind: host.authMethod === 'keychain-key' ? 'key' : 'password',
        secret:
          host.authMethod === 'keychain-key' ? (payload.secret ?? '') : (payload.password ?? ''),
        passphrase: payload.passphrase || undefined,
      });
    }
    sessionStorage.setItem('dockflow-terminal-host', String(host.id));
    getRemoteHost().openPanel('terminal');
  };
  const shareUrl = status.data?.shareUrl ?? null;
  useEffect(() => {
    if (!shareUrl) {
      setQr(null);
      return;
    }
    let cancelled = false;
    import('qrcode')
      .then(({ default: QRCode }) => QRCode.toDataURL(shareUrl, { width: 180, margin: 1 }))
      .then((url) => {
        if (!cancelled) setQr(url);
      })
      .catch(() => setQr(null));
    return () => {
      cancelled = true;
    };
  }, [shareUrl]);

  useToolbarContributions('remote', {
    actions: [
      {
        id: 'remote.refresh',
        label: t('remote.refresh'),
        icon: RefreshCw,
        onSelect: () => invalidate(),
      },
    ],
    status: status.data?.loggedIn
      ? [{ id: 'remote.state', label: status.data.self?.dnsName ?? status.data.backendState }]
      : [],
  });
  return {
    t,
    session,
    authKey,
    setAuthKey,
    hostname,
    setHostname,
    qr,
    hostName,
    setHostName,
    hostAddress,
    setHostAddress,
    hostUser,
    setHostUser,
    hostPort,
    setHostPort,
    hostAuth,
    setHostAuth,
    hostCredentialItem,
    setHostCredentialItem,
    vaultItems,
    vaultStatus,
    netcheck,
    taildropTarget,
    setTaildropTarget,
    routesText,
    setRoutesText,
    dnsText,
    serveHttpsPort,
    setServeHttpsPort,
    serveTargetPort,
    setServeTargetPort,
    servePath,
    setServePath,
    lockText,
    status,
    hosts,
    install,
    login,
    up,
    down,
    logout,
    serve,
    funnel,
    ping,
    exitNode,
    prefs,
    peerHost,
    netcheckMut,
    taildropReceive,
    taildropSend,
    setRoutes,
    advertiseExit,
    dnsStatus,
    serveMapping,
    accounts,
    switchAccount,
    lockStatus,
    bugReport,
    updateCheck,
    updateApply,
    updateAvailable,
    whois,
    setActive,
    createHost,
    deleteHost,
    testHost,
    connectShell,
    shareUrl,
  };
}
