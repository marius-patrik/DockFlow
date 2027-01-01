# Remote host-shell <!-- req:remote-host-shell-0001 -->

Preserved contract detail (former plan: remote-host-shell.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:remote-host-shell-0002 -->

Any SSH server, many per account, no hardcoded host. Auth per host: <!-- req:remote-host-shell-0003 -->
`agent` (system ssh-agent/config), `identity-file`, `keychain-key`
(SSH private key + optional passphrase from a Keychain `key` item),
`keychain-password` (system-login password from a Keychain `login` item).
Host row stores only `auth_method` + `credential_item_id` (keychain item
id, metadata) — never a secret. Client unlocks vault, sends secret once
per connect to `hosts.setCredential`; server keeps it in memory only
(15 min TTL, per user+host), materialises a 0600 temp key / SSH_ASKPASS
helper per spawn and deletes it after. Terminal WS accepts `hostId` so
each host gets its own shell without switching the active host.
