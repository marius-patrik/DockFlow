/**
 * Remote server picker/login UI (.agents/notes/plans/remote-server-login.md):
 * the client-side registry of Dockflow environments the user can log
 * in to, wherever each server runs — via that machine's system login
 * or an SSH key. Starts empty; no server is built in or hardcoded.
 * Selecting an entry runs the session wiring (handshake ->
 * setActiveRemoteServer -> auth refetch -> epoch teardown); the
 * selection is persisted only once the endpoint actually moved, and
 * failure states say exactly why it did not. SSH-forward entries run
 * through the desktop shell runner (probe + TOFU + tunnel); the web
 * client reports `ssh-bootstrap-unavailable` instead of faking one.
 * `needs-auth` gets its own dialog: the endpoint already moved, so
 * signing in happens against that server — never a password here.
 */
export const REGISTRY_CHANGED_EVENT = 'dockflow:remote-servers-changed';

export const STARTUP_DISMISSED_KEY = 'dockflow.remote-servers.startup-dismissed.v1';

export const EMPTY_FORM = {
  name: '',
  origin: '',
  authMethod: 'ssh-key',
  transport: 'direct',
  sshHostname: '',
  sshUsername: '',
  sshPort: '22',
  sshAlias: '',
  sshIdentityFile: '',
  sshProxyJump: '',
  color: '',
  icon: '',
};

export type ServerForm = typeof EMPTY_FORM;
