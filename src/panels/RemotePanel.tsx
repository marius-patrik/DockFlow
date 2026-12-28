import { Copy, Globe, Monitor, Network, Plus, Server, Share2, Trash2 } from 'lucide-react';
import { SignInRequired } from '@/components/PanelStates';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import type { HostAuthMethod } from '@/lib/host-types';
import { useRemotePanel } from './RemotePanel/use-remote-panel';

/**
 * Remote panel (docs/plans/remote-tailscale.md): managed Tailscale
 * client + SSH host management in one tab. Connect this Dockflow to a
 * tailnet, share its MagicDNS HTTPS URL (link + QR) to open it on any
 * tailnet device, turn peers into SSH hosts, switch the active host.
 */
function formatBytes(bytes: number): string {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** i).toFixed(i ? 1 : 0)} ${units[i]}`;
}
export function RemotePanel() {
  const core = useRemotePanel();
  const {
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
    whois,
    setActive,
    createHost,
    deleteHost,
    importConfig,
    testHost,
    connectShell,
    shareUrl,
  } = core;
  if (!session) return <SignInRequired />;
  const ts = status.data;

  return (
    <div className="h-full overflow-y-auto p-4">
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        <section aria-label={t('remote.tailscale')}>
          <h2 className="mb-1 flex items-center gap-2 text-base font-semibold">
            <Network className="size-4" /> {t('remote.tailscale')}
          </h2>
          <p className="mb-3 text-sm text-muted-foreground">{t('remote.tailscaleHint')}</p>
          {status.isLoading ? (
            <p className="text-sm text-muted-foreground">{t('remote.loading')}</p>
          ) : status.isError ? (
            <p className="text-sm text-destructive">{status.error.message}</p>
          ) : ts ? (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span
                  className={`inline-block size-2 rounded-full ${ts.loggedIn ? 'bg-success' : 'bg-muted-foreground'}`}
                />
                <span className="font-medium">
                  {ts.loggedIn
                    ? (ts.self?.dnsName ?? ts.backendState)
                    : ts.available
                      ? ts.backendState
                      : t('remote.notInstalled')}
                </span>
                {ts.version ? <span className="text-muted-foreground">v{ts.version}</span> : null}
                <span className="text-muted-foreground">
                  {ts.mode === 'managed'
                    ? t('remote.modeManaged')
                    : ts.mode === 'system'
                      ? t('remote.modeSystem')
                      : ''}
                </span>
                {ts.tailnet ? <span className="text-muted-foreground">{ts.tailnet}</span> : null}
                {ts.keyExpiry ? (
                  <span className="text-muted-foreground">
                    {t('remote.keyExpiry', { date: ts.keyExpiry.slice(0, 10) })}
                  </span>
                ) : null}
              </div>
              {ts.note ? <p className="text-xs text-muted-foreground">{ts.note}</p> : null}
              {ts.health.length ? (
                <div className="rounded-lg border border-destructive/40 p-3">
                  <p className="text-sm font-medium">{t('remote.health')}</p>
                  {ts.health.map((warning) => (
                    <p key={warning} className="text-sm text-destructive">
                      {warning}
                    </p>
                  ))}
                </div>
              ) : null}
              {ts.certDomains.length ? (
                <p className="text-xs text-muted-foreground">
                  {t('remote.certDomains')}: {ts.certDomains.join(', ')}
                </p>
              ) : null}
              {ts.keyExpiryState === 'soon' || ts.keyExpiryState === 'expired' ? (
                <p className="text-sm text-destructive">
                  {t('remote.keyExpiryWarning', { days: ts.keyExpiryDaysLeft ?? 0 })}
                </p>
              ) : null}
              {ts.socks5 ? (
                <p className="text-xs text-muted-foreground">
                  {t('remote.socks5')}: {ts.socks5}
                  {ts.daemonRestarts
                    ? ` · ${t('remote.daemonRestarts', { count: ts.daemonRestarts })}`
                    : ''}
                </p>
              ) : null}
              {ts.authUrl && !ts.loggedIn ? (
                <p className="text-sm">
                  {t('remote.finishLogin')}{' '}
                  <a className="underline" href={ts.authUrl} target="_blank" rel="noreferrer">
                    {ts.authUrl}
                  </a>
                </p>
              ) : null}

              {!ts.available ? (
                <div>
                  <Button onClick={() => install.mutate()} disabled={install.isPending}>
                    {install.isPending ? t('remote.installing') : t('remote.install')}
                  </Button>
                </div>
              ) : !ts.loggedIn ? (
                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap gap-2">
                    <Input
                      value={hostname}
                      onChange={(e) => setHostname(e.target.value)}
                      aria-label={t('remote.nodeName')}
                      placeholder={t('remote.nodeName')}
                      className="w-44"
                    />
                    <Button
                      onClick={() => login.mutate({ hostname: hostname || undefined })}
                      disabled={login.isPending}
                    >
                      {t('remote.connect')}
                    </Button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Input
                      value={authKey}
                      onChange={(e) => setAuthKey(e.target.value)}
                      aria-label={t('remote.authKey')}
                      placeholder={t('remote.authKey')}
                      type="password"
                      className="w-72"
                    />
                    <Button
                      variant="outline"
                      disabled={!authKey || up.isPending}
                      onClick={() => up.mutate({ authKey, hostname: hostname || undefined })}
                    >
                      {t('remote.connectWithKey')}
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant={ts.serveEnabled ? 'default' : 'outline'}
                      onClick={() => serve.mutate({ enabled: !ts.serveEnabled, httpsPort: 443 })}
                      disabled={serve.isPending}
                    >
                      <Share2 className="size-4" />
                      {ts.serveEnabled ? t('remote.serveOff') : t('remote.serveOn')}
                    </Button>
                    <Tip content={t('remote.funnelHint')}>
                      <Button
                        variant={ts.funnelEnabled ? 'destructive' : 'outline'}
                        onClick={() =>
                          funnel.mutate({ enabled: !ts.funnelEnabled, httpsPort: 443 })
                        }
                        disabled={funnel.isPending}
                      >
                        <Globe className="size-4" />
                        {ts.funnelEnabled ? t('remote.funnelOff') : t('remote.funnelOn')}
                      </Button>
                    </Tip>
                    <Button variant="ghost" onClick={() => down.mutate()}>
                      {t('remote.disconnect')}
                    </Button>
                    <Button variant="ghost" onClick={() => logout.mutate()}>
                      {t('remote.logout')}
                    </Button>
                  </div>
                  {shareUrl ? (
                    <div className="flex items-center gap-4 rounded-lg border p-3">
                      {qr ? <img src={qr} alt={shareUrl} className="size-[120px]" /> : null}
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{t('remote.openAnywhere')}</p>
                        <p className="truncate text-sm text-muted-foreground">{shareUrl}</p>
                        <Button
                          variant="outline"
                          size="sm"
                          className="mt-2"
                          onClick={() => {
                            navigator.clipboard.writeText(shareUrl);
                            toast.add({ title: t('remote.copied') });
                          }}
                        >
                          <Copy className="size-3.5" /> {t('remote.copyLink')}
                        </Button>
                      </div>
                    </div>
                  ) : null}
                  <div className="flex flex-wrap gap-4 text-sm">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={ts.acceptRoutes}
                        onChange={(e) => prefs.mutate({ acceptRoutes: e.target.checked })}
                      />
                      {t('remote.acceptRoutes')}
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={ts.acceptDns}
                        onChange={(e) => prefs.mutate({ acceptDns: e.target.checked })}
                      />
                      {t('remote.acceptDns')}
                      {ts.magicDnsSuffix ? ` (${ts.magicDnsSuffix})` : ''}
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={ts.shieldsUp}
                        onChange={(e) => prefs.mutate({ shieldsUp: e.target.checked })}
                      />
                      {t('remote.shieldsUp')}
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={ts.sshServer}
                        onChange={(e) => prefs.mutate({ ssh: e.target.checked })}
                      />
                      {t('remote.sshServer')}
                    </label>
                  </div>
                  <div className="flex flex-col gap-2">
                    <h3 className="text-sm font-semibold">{t('remote.diagnostics')}</h3>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={netcheckMut.isPending}
                        onClick={() => netcheckMut.mutate()}
                      >
                        {t('remote.netcheck')}
                      </Button>
                      {netcheck ? (
                        <span className="text-sm text-muted-foreground">{netcheck}</span>
                      ) : null}
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={bugReport.isPending}
                        onClick={() => bugReport.mutate()}
                      >
                        {t('remote.bugReport')}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={updateCheck.isPending}
                        onClick={() => updateCheck.mutate()}
                      >
                        {t('remote.checkForUpdates')}
                      </Button>
                    </div>
                    <h3 className="text-sm font-semibold">{t('remote.taildrop')}</h3>
                    <div className="flex flex-wrap items-center gap-2">
                      <Input
                        value={taildropTarget}
                        onChange={(e) => setTaildropTarget(e.target.value)}
                        placeholder={t('remote.taildropTarget')}
                        aria-label={t('remote.taildropTarget')}
                        className="w-52"
                      />
                      <label className="text-sm">
                        <input
                          type="file"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file || !taildropTarget) return;
                            const buf = new Uint8Array(await file.arrayBuffer());
                            let bin = '';
                            for (const b of buf) bin += String.fromCharCode(b);
                            taildropSend.mutate({
                              target: taildropTarget,
                              name: file.name,
                              contentBase64: btoa(bin),
                            });
                          }}
                        />
                        <span className="cursor-pointer underline">{t('remote.taildropSend')}</span>
                      </label>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={taildropReceive.isPending}
                        onClick={() => taildropReceive.mutate()}
                      >
                        {t('remote.taildropReceive')}
                      </Button>
                    </div>
                  </div>
                  <div className="flex flex-col gap-2">
                    <h3 className="text-sm font-semibold">{t('remote.routes')}</h3>
                    <p className="text-xs text-muted-foreground">{t('remote.routesHint')}</p>
                    {ts.pendingRoutes.length ? (
                      <p className="text-sm text-destructive">
                        {t('remote.routesPending', { routes: ts.pendingRoutes.join(', ') })}
                      </p>
                    ) : null}
                    <div className="flex flex-wrap items-center gap-2">
                      <Input
                        value={routesText ?? ts.advertisedRoutes.join(', ')}
                        onChange={(e) => setRoutesText(e.target.value)}
                        placeholder={t('remote.routesPlaceholder')}
                        aria-label={t('remote.routes')}
                        className="w-72"
                      />
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={setRoutes.isPending}
                        onClick={() => {
                          const routes = (routesText ?? '').split(/[\s,]+/).filter(Boolean);
                          setRoutes.mutate({ routes });
                        }}
                      >
                        {t('remote.routesSave')}
                      </Button>
                      <label className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={ts.advertiseExitNode}
                          onChange={(e) => advertiseExit.mutate({ enabled: e.target.checked })}
                        />
                        {t('remote.advertiseExitNode')}
                      </label>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={dnsStatus.isPending}
                        onClick={() => dnsStatus.mutate()}
                      >
                        {t('remote.dnsStatus')}
                      </Button>
                      {dnsText ? (
                        <span className="text-sm text-muted-foreground">{dnsText}</span>
                      ) : null}
                    </div>
                    <h3 className="text-sm font-semibold">{t('remote.serveMappings')}</h3>
                    <ul className="flex flex-col divide-y rounded-lg border">
                      {ts.serveMappings.map((m) => (
                        <li
                          key={`${m.hostPort}${m.path}`}
                          className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm"
                        >
                          <span className="font-medium">
                            https://{m.hostPort}
                            {m.path}
                          </span>
                          <span className="text-muted-foreground">{m.target}</span>
                          {m.funnel ? (
                            <span className="text-destructive">{t('remote.funnelBadge')}</span>
                          ) : null}
                          {m.httpsPort ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="ml-auto"
                              onClick={() =>
                                serveMapping.mutate({
                                  enabled: false,
                                  httpsPort: m.httpsPort as number,
                                  path: m.path,
                                })
                              }
                            >
                              {t('remote.remove')}
                            </Button>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                    <div className="flex flex-wrap items-center gap-2">
                      <Input
                        value={serveHttpsPort}
                        onChange={(e) => setServeHttpsPort(e.target.value)}
                        aria-label={t('remote.httpsPort')}
                        placeholder={t('remote.httpsPort')}
                        className="w-28"
                      />
                      <Input
                        value={serveTargetPort}
                        onChange={(e) => setServeTargetPort(e.target.value)}
                        aria-label={t('remote.targetPort')}
                        placeholder={t('remote.targetPort')}
                        className="w-28"
                      />
                      <Input
                        value={servePath}
                        onChange={(e) => setServePath(e.target.value)}
                        aria-label={t('remote.servePath')}
                        placeholder={t('remote.servePath')}
                        className="w-28"
                      />
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={serveMapping.isPending}
                        onClick={() =>
                          serveMapping.mutate({
                            enabled: true,
                            httpsPort: Number(serveHttpsPort),
                            targetPort: Number(serveTargetPort),
                            path: servePath.startsWith('/') ? servePath : `/${servePath}`,
                          })
                        }
                      >
                        {t('remote.serveAdd')}
                      </Button>
                    </div>
                  </div>
                  <div className="flex flex-col gap-2">
                    <h3 className="text-sm font-semibold">{t('remote.accounts')}</h3>
                    <ul className="flex flex-col divide-y rounded-lg border">
                      {(accounts.data?.accounts ?? []).map((account) => (
                        <li
                          key={account.id}
                          className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm"
                        >
                          <span className="font-medium">{account.tailnet || account.id}</span>
                          <span className="text-muted-foreground">{account.account}</span>
                          {account.current ? (
                            <span className="ml-auto text-muted-foreground">
                              {t('remote.accountCurrent')}
                            </span>
                          ) : (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="ml-auto"
                              disabled={switchAccount.isPending}
                              onClick={() => switchAccount.mutate({ id: account.id })}
                            >
                              {t('remote.accountSwitch')}
                            </Button>
                          )}
                        </li>
                      ))}
                    </ul>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={lockStatus.isPending}
                        onClick={() => lockStatus.mutate()}
                      >
                        {t('remote.lockStatus')}
                      </Button>
                      {lockText ? (
                        <span className="text-sm text-muted-foreground">{lockText}</span>
                      ) : null}
                    </div>
                  </div>
                  <div>
                    <h3 className="mb-2 text-sm font-semibold">
                      {t('remote.peers')} ({ts.peers.length})
                    </h3>
                    <ul className="flex flex-col divide-y rounded-lg border">
                      {ts.peers.map((peer) => (
                        <li
                          key={peer.id}
                          className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm"
                        >
                          <span
                            className={`inline-block size-2 rounded-full ${peer.online ? 'bg-success' : 'bg-muted-foreground'}`}
                          />
                          <span className="font-medium">{peer.hostname}</span>
                          <span className="text-muted-foreground">{peer.dnsName}</span>
                          <span className="text-muted-foreground">{peer.ips[0] ?? ''}</span>
                          <span className="text-muted-foreground">{peer.os}</span>
                          <span className="text-muted-foreground">
                            {peer.connection === 'direct'
                              ? `${t('remote.direct')} ${peer.curAddr}`
                              : peer.connection === 'relay'
                                ? t('remote.relayVia', { relay: peer.relay || 'DERP' })
                                : peer.connection === 'idle'
                                  ? t('remote.idle')
                                  : peer.lastSeen
                                    ? t('remote.lastSeen', {
                                        date: peer.lastSeen.slice(0, 16).replace('T', ' '),
                                      })
                                    : ''}
                          </span>
                          {peer.rxBytes || peer.txBytes ? (
                            <span className="text-muted-foreground">
                              {t('remote.traffic', {
                                rx: formatBytes(peer.rxBytes),
                                tx: formatBytes(peer.txBytes),
                              })}
                            </span>
                          ) : null}
                          {peer.tags.length ? (
                            <span className="text-muted-foreground">{peer.tags.join(' ')}</span>
                          ) : null}
                          {peer.shareeNode ? (
                            <span className="text-muted-foreground">{t('remote.sharedNode')}</span>
                          ) : null}
                          <span className="ml-auto flex gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => ping.mutate({ target: peer.dnsName || peer.hostname })}
                            >
                              {t('remote.ping')}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => whois.mutate({ target: peer.ips[0] || peer.dnsName })}
                            >
                              {t('remote.whois')}
                            </Button>
                            {peer.exitNodeOption ? (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() =>
                                  exitNode.mutate({
                                    exitNode: ts.exitNodeId === peer.id ? null : peer.id,
                                  })
                                }
                              >
                                {ts.exitNodeId === peer.id
                                  ? t('remote.exitNodeOff')
                                  : t('remote.exitNodeOn')}
                              </Button>
                            ) : null}
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                peerHost.mutate({
                                  name: peer.hostname,
                                  hostname: peer.dnsName || peer.ips[0] || peer.hostname,
                                })
                              }
                            >
                              <Plus className="size-3.5" /> {t('remote.addSshHost')}
                            </Button>
                          </span>
                        </li>
                      ))}
                      {ts.peers.length === 0 ? (
                        <li className="px-3 py-2 text-sm text-muted-foreground">
                          {t('remote.noPeers')}
                        </li>
                      ) : null}
                    </ul>
                  </div>
                </>
              )}
            </div>
          ) : null}
        </section>

        <section aria-label={t('remote.sshHosts')}>
          <h2 className="mb-1 flex items-center gap-2 text-base font-semibold">
            <Server className="size-4" /> {t('remote.sshHosts')}
          </h2>
          <p className="mb-3 text-sm text-muted-foreground">{t('remote.sshHint')}</p>
          <ul className="mb-3 flex flex-col divide-y rounded-lg border">
            {(hosts.data?.hosts ?? []).map((host) => (
              <li
                key={String(host.id)}
                className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm"
              >
                {host.kind === 'ssh' ? (
                  <Server className="size-4" />
                ) : (
                  <Monitor className="size-4" />
                )}
                <span className="font-medium">{host.name}</span>
                {host.hostname ? (
                  <span className="text-muted-foreground">
                    {host.username ? `${host.username}@` : ''}
                    {host.hostname}
                  </span>
                ) : null}
                <span className="ml-auto flex gap-1">
                  {hosts.data?.activeId === host.id ? (
                    <span className="px-2 text-muted-foreground">{t('remote.active')}</span>
                  ) : (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setActive.mutate({ hostId: host.id })}
                    >
                      {t('remote.switch')}
                    </Button>
                  )}
                  {host.kind === 'ssh' ? (
                    <>
                      <Button variant="ghost" size="sm" onClick={() => void connectShell(host)}>
                        {t('hosts.shell')}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => testHost.mutate({ hostId: host.id })}
                      >
                        {t('hosts.test')}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={t('hosts.delete')}
                        onClick={() => deleteHost.mutate({ id: host.id as number })}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Input
              value={hostName}
              onChange={(e) => setHostName(e.target.value)}
              placeholder={t('hosts.name')}
              aria-label={t('hosts.name')}
              className="w-36"
            />
            <Input
              value={hostAddress}
              onChange={(e) => setHostAddress(e.target.value)}
              placeholder={t('hosts.hostname')}
              aria-label={t('hosts.hostname')}
              className="w-52"
            />
            <Input
              value={hostUser}
              onChange={(e) => setHostUser(e.target.value)}
              placeholder={t('hosts.username')}
              aria-label={t('hosts.username')}
              className="w-32"
            />
            <Input
              value={hostPort}
              onChange={(e) => setHostPort(e.target.value)}
              placeholder={t('hosts.port')}
              aria-label={t('hosts.port')}
              className="w-20"
              inputMode="numeric"
            />
            <select
              value={hostAuth}
              onChange={(e) => setHostAuth(e.target.value as HostAuthMethod)}
              aria-label={t('hosts.authMethod')}
              className="h-9 rounded-md border bg-transparent px-2 text-sm"
            >
              <option value="agent">{t('hosts.authAgent')}</option>
              <option value="identity-file">{t('hosts.authIdentityFile')}</option>
              <option value="keychain-key">{t('hosts.authKeychainKey')}</option>
              <option value="keychain-password">{t('hosts.authKeychainPassword')}</option>
            </select>
            {hostAuth.startsWith('keychain') ? (
              <select
                value={hostCredentialItem}
                onChange={(e) => setHostCredentialItem(e.target.value)}
                aria-label={t('hosts.credentialItem')}
                className="h-9 rounded-md border bg-transparent px-2 text-sm"
              >
                <option value="">
                  {vaultStatus === 'unlocked'
                    ? t('hosts.credentialItem')
                    : t('hosts.unlockKeychain')}
                </option>
                {vaultItems
                  .filter((i) => i.record.type === (hostAuth === 'keychain-key' ? 'key' : 'login'))
                  .map((i) => (
                    <option key={i.record.id} value={i.record.id}>
                      {i.record.title}
                    </option>
                  ))}
              </select>
            ) : null}
            <Button
              disabled={!hostName || !hostAddress || createHost.isPending}
              onClick={() =>
                createHost.mutate({
                  name: hostName,
                  hostname: hostAddress,
                  username: hostUser || null,
                  port: Number(hostPort) || 22,
                  authMethod: hostAuth,
                  credentialItemId: hostCredentialItem || null,
                })
              }
            >
              <Plus className="size-4" /> {t('hosts.add')}
            </Button>
            <Button variant="outline" onClick={() => importConfig.mutate()}>
              {t('hosts.importConfig')}
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}
