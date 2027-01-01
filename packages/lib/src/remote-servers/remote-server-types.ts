/**
 * Remote Dockflow server contract (.agents/requirements/remote-server-login.md).
 *
 * A remote server is a whole Dockflow environment: the machine its
 * server process runs on. The client keeps a registry of these and
 * logs in to the selected one with that machine's actual system
 * login or an SSH key. No server is built in or hardcoded; the
 * registry starts empty and every entry is user-configured.
 */
export type RemoteServerAuthMethod = 'ssh-key' | 'system-login';

export type RemoteServerTransport = 'direct' | 'ssh-forward' | 'tailscale';

export interface RemoteServerSshTarget {
  hostname: string;
  username: string | null;
  port: number;
  identityFile: string | null;
  proxyJump: string | null;
  /** ~/.ssh/config alias; when set, connects via the alias. */
  alias: string | null;
}

export interface RemoteServerEntry {
  id: string;
  name: string;
  /** Origin the Dockflow server answers on, e.g. https://host:8443. */
  origin: string;
  authMethod: RemoteServerAuthMethod;
  transport: RemoteServerTransport;
  ssh: RemoteServerSshTarget | null;
  /** Adjustable presentation; never identity. */
  color: string | null;
  icon: string | null;
}

export interface RemoteServerRegistry {
  servers: RemoteServerEntry[];
  activeServerId: string | null;
}

export const EMPTY_REMOTE_SERVER_REGISTRY: RemoteServerRegistry = {
  servers: [],
  activeServerId: null,
};

export const MAX_REMOTE_SERVERS = 50;
