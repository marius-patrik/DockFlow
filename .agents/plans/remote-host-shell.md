# Remote host-shell

Any SSH server, many per account, no hardcoded host. Auth per host:
`agent` (system ssh-agent/config), `identity-file`, `keychain-key`
(SSH private key + optional passphrase from a Keychain `key` item),
`keychain-password` (system-login password from a Keychain `login` item).
Host row stores only `auth_method` + `credential_item_id` (keychain item
id, metadata) — never a secret. Client unlocks vault, sends secret once
per connect to `hosts.setCredential`; server keeps it in memory only
(15 min TTL, per user+host), materialises a 0600 temp key / SSH_ASKPASS
helper per spawn and deletes it after. Terminal WS accepts `hostId` so
each host gets its own shell without switching the active host.
