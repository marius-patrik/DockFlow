# Repository i18n (slice 27)

Contract for the last actionable Repository parity box
(`docs/parity/github.md`: "i18n EN/CS/SK for all GitHub strings"). The other
five open boxes have no GitHub API (PATs, sessions, pin mutation, social
preview upload, native convert-to-discussion) and stay annotated.

## Approach

- One `repository.*` namespace in the existing i18n resources
  (`src/i18n/index.ts` EN inline, `cs.ts`/`sk.ts` lazy), so the shipped
  parity gate (`tests/unit/i18n-parity.test.ts`) covers every new key:
  same keys, non-empty, same `{{placeholders}}` in all three locales.
- Components read strings with `useTranslation()` and `t('repository.…')`;
  non-component helpers use the shared `i18n` instance, matching
  `relativeTime`/`formatBytes` in `src/components/github/shared.tsx`.
- User/GitHub content (repo names, descriptions, topics, logins, branch
  names, markdown) is never translated; only Dockflow chrome copy is.
- Counts use interpolation (`{{visible}}`, `{{total}}`, `{{count}}`) so
  word order is locale-owned.

## Slice 27 scope (shell + highest-traffic surfaces)

- Panel shell (`GitHubBrowser.tsx`): nav/toolbar/context labels,
  back/forward, new issue/PR, notifications, clone, refresh, sign-in and
  empty states.
- Repository list (`repo-list.tsx`): search, sort/visibility/owner
  filters, hide forks/archived, counts, badges, error/empty states.
- Repository detail header + tab strip (`repo-detail.tsx`): all 16 tab
  labels, visibility/fork/archived badges, pushed readout, README empty
  state, load errors.
- Shared components (`shared.tsx`): unknown user, state badges
  (open/closed/merged/draft), no-description, commented readout, comment
  composer + saved replies.

## Remainder (box stays open, annotated)

Deep surfaces keep English chrome until follow-up slices move them onto
the same namespace: thread detail/meta, settings/admin, actions,
security, projects, orgs, gists, discussions, explore, wiki, code,
insights, packages, releases, refs, search/notifications, account,
codespaces/copilot, connect dialog. Each follow-up is mechanical:
add keys in all three locales, swap literals for `t(...)`.
