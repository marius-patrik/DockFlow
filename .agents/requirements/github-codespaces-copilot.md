# GitHub Codespaces + Copilot settings (Repository slice 26) <!-- req:github-codespaces-copilot-0001 -->

Preserved contract detail (former plan: github-codespaces-copilot.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:github-codespaces-copilot-0002 -->

Contract for `.agents/requirements/github.md` §16 "Codespaces settings, Copilot settings". <!-- req:github-codespaces-copilot-0003 -->

## Surface <!-- req:github-codespaces-copilot-0004 -->

Account settings (Repository panel) gains two sections; every operation is a <!-- req:github-codespaces-copilot-0005 -->
tRPC procedure under `integrations.*`, so it auto-projects as an MCP tool with
the same gates as the human UI. No new dependencies, no profile special cases.

### Codespaces <!-- req:github-codespaces-copilot-0006 -->

- `githubCodespaces` — list the viewer's codespaces (name, display name, <!-- req:github-codespaces-copilot-0007 -->
  state, repo, branch, machine, idle timeout, retention expiry, last used,
  web URL).
- `githubCodespaceMachines {owner, repo}` — machine types available for a repo. <!-- req:github-codespaces-copilot-0008 -->
- `githubCreateCodespace {owner, repo, branch?, machine?, displayName?, <!-- req:github-codespaces-copilot-0009 -->
  idleTimeoutMinutes?, retentionPeriodMinutes?, devcontainerPath?}` — create
  with repo; inputs validated by the pure engine before the API call.
- `githubCodespaceAction {name, action: start|stop|delete}`. <!-- req:github-codespaces-copilot-0010 -->
- `githubUpdateCodespace {name, displayName?, idleTimeoutMinutes?}`. <!-- req:github-codespaces-copilot-0011 -->
- `githubCodespaceSecrets` — user development-environment secrets (name, <!-- req:github-codespaces-copilot-0012 -->
  visibility, selected repositories, timestamps; values are write-only).
- `githubSetCodespaceSecret {name, value}` — sealed-box encrypted server-side <!-- req:github-codespaces-copilot-0013 -->
  with the account public key (same `github-sealed-box.ts` as Actions secrets);
  the plaintext never leaves the server request.
- `githubDeleteCodespaceSecret {name}`. <!-- req:github-codespaces-copilot-0014 -->

### Copilot <!-- req:github-codespaces-copilot-0015 -->

GitHub exposes Copilot administration per organisation, not personal <!-- req:github-codespaces-copilot-0016 -->
suggestion/policy settings, so the section is org-scoped and says so:

- `githubCopilotOrgs` — the viewer's organisations with their Copilot billing <!-- req:github-codespaces-copilot-0017 -->
  summary where readable (plan, seat breakdown, public-code-suggestions and
  seat-management policies); orgs without Copilot / without access settle to
  a plain note, never an error for the whole list.
- `githubCopilotSeats {org}` — seat assignments (assignee, team, last <!-- req:github-codespaces-copilot-0018 -->
  activity, pending cancellation).
- `githubCopilotSeatAction {org, usernames[], action: add|cancel}` — assign or <!-- req:github-codespaces-copilot-0019 -->
  cancel seats for users.

## Pure engine <!-- req:github-codespaces-copilot-0020 -->

`packages/lib/src/github-codespaces-copilot.ts`: codespace state label + start/stop <!-- req:github-codespaces-copilot-0021 -->
eligibility, machine label, idle-timeout/retention bounds, secret-name and
display-name validation, create-input validation, Copilot plan/policy labels
and seat summary. Unit-tested; shared by panel and server.

## Honest limits <!-- req:github-codespaces-copilot-0022 -->

- Personal Copilot settings (suggestions in the editor, public-code matching <!-- req:github-codespaces-copilot-0023 -->
  for an individual plan, content exclusions for personal repos) have no
  user-token API; the UI states this instead of faking toggles.
- Codespace creation can be refused by org policy / billing; GitHub's error <!-- req:github-codespaces-copilot-0024 -->
  is surfaced verbatim.
- Opening a codespace is the web URL GitHub returns (explicit user action). <!-- req:github-codespaces-copilot-0025 -->
