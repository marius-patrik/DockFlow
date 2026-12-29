# Anyone requirements

Dockflow is for anyone: no person, machine, account, host, locale, or
profile is special-cased in product code, defaults, ops, or fixtures.
Remaining work is tracked as individual PLAN BACKLOG rows (issue #275);
anyone invites are not approved — host login is the gate and the invite
mechanism is to be rethought.

- Per-user workspace roots and data directories, with capability
  grants per host/path instead of one shared tree and one host-access
  boolean.
- Per-user SSH identity and hosts; SSH configuration and keys belong
  to the account, not the server process.
- Explicit owner/admin/member roles, assigned deliberately, with
  ownership transfer; first registration alone grants no standing
  privilege beyond initial setup.
- Parameterised ops origin and install paths: generated units and
  examples derive home, prefix, origin, and tool discovery from the
  deployment, with a setup check naming anything missing.
- Locale, region, and timezone as account settings seeded from the
  browser; formatting uses the account locale through `Intl`
  everywhere, including server-side exports and schedules.
- Generic sample and fixture data: examples name no operator,
  machine, account, or home directory.
- A configurable assistant bridge (name, avatar, transport per
  deployment or per user) with no named-agent special case in schema,
  API, UI, settings, or environment.
