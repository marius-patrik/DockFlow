# GitHub Codespaces + Copilot settings (Repository slice 26)

Contract for `.agents/notes/requirements/github.md` §16 "Codespaces settings, Copilot settings".

## Surface

Account settings (Repository panel) gains two sections; every operation is a
tRPC procedure under `integrations.*`, so it auto-projects as an MCP tool with
the same gates as the human UI. No new dependencies, no profile special cases.

### Codespaces

- `githubCodespaces` — list the viewer's codespaces (name, display name,
  state, repo, branch, machine, idle timeout, retention expiry, last used,
  web URL).
- `githubCodespaceMachines {owner, repo}` — machine types available for a repo.
- `githubCreateCodespace {owner, repo, branch?, machine?, displayName?,
  idleTimeoutMinutes?, retentionPeriodMinutes?, devcontainerPath?}` — create
  with repo; inputs validated by the pure engine before the API call.
- `githubCodespaceAction {name, action: start|stop|delete}`.
- `githubUpdateCodespace {name, displayName?, idleTimeoutMinutes?}`.
- `githubCodespaceSecrets` — user development-environment secrets (name,
  visibility, selected repositories, timestamps; values are write-only).
- `githubSetCodespaceSecret {name, value}` — sealed-box encrypted server-side
  with the account public key (same `github-sealed-box.ts` as Actions secrets);
  the plaintext never leaves the server request.
- `githubDeleteCodespaceSecret {name}`.

### Copilot

GitHub exposes Copilot administration per organisation, not personal
suggestion/policy settings, so the section is org-scoped and says so:

- `githubCopilotOrgs` — the viewer's organisations with their Copilot billing
  summary where readable (plan, seat breakdown, public-code-suggestions and
  seat-management policies); orgs without Copilot / without access settle to
  a plain note, never an error for the whole list.
- `githubCopilotSeats {org}` — seat assignments (assignee, team, last
  activity, pending cancellation).
- `githubCopilotSeatAction {org, usernames[], action: add|cancel}` — assign or
  cancel seats for users.

## Pure engine

`packages/client/src/lib/github-codespaces-copilot.ts`: codespace state label + start/stop
eligibility, machine label, idle-timeout/retention bounds, secret-name and
display-name validation, create-input validation, Copilot plan/policy labels
and seat summary. Unit-tested; shared by panel and server.

## Honest limits

- Personal Copilot settings (suggestions in the editor, public-code matching
  for an individual plan, content exclusions for personal repos) have no
  user-token API; the UI states this instead of faking toggles.
- Codespace creation can be refused by org policy / billing; GitHub's error
  is surfaced verbatim.
- Opening a codespace is the web URL GitHub returns (explicit user action).
