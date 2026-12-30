import { describe, expect, test } from 'bun:test';
import { buildAuditPhrase } from '../../../packages/client/src/lib/build-audit-phrase';
import { ORG_PRIVILEGE_FIELDS } from '../../../packages/client/src/lib/github-org-settings';
import { isValidActionsName } from '../../../packages/client/src/lib/is-valid-actions-name';
import { normaliseOrgActionsPermissions } from '../../../packages/client/src/lib/normalise-org-actions-permissions';
import { normaliseSecretVisibility } from '../../../packages/client/src/lib/normalise-secret-visibility';
import { parseActionPatterns } from '../../../packages/client/src/lib/parse-action-patterns';
import { readOrgPrivileges } from '../../../packages/client/src/lib/read-org-privileges';
import { sanitiseOrgPrivilegePatch } from '../../../packages/client/src/lib/sanitise-org-privilege-patch';
import { summariseAuditEntry } from '../../../packages/client/src/lib/summarise-audit-entry';
import { summariseSamlState } from '../../../packages/client/src/lib/summarise-saml-state';

describe('org privileges', () => {
  test('catalogue keys are unique', () => {
    const keys = ORG_PRIVILEGE_FIELDS.map((field) => field.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  test('reads typed values and omits absent or mistyped fields', () => {
    const values = readOrgPrivileges({
      default_repository_permission: 'write',
      members_can_create_repositories: true,
      members_allowed_repository_creation_type: 'private',
      members_can_fork_private_repositories: 'yes',
      unrelated: true,
    });
    expect(values).toEqual({
      default_repository_permission: 'write',
      members_can_create_repositories: true,
      members_allowed_repository_creation_type: 'private',
    });
  });

  test('patch sanitiser drops unknown keys and bad enum values', () => {
    expect(
      sanitiseOrgPrivilegePatch({
        default_repository_permission: 'owner',
        web_commit_signoff_required: false,
        billing_email: 'x@example.com',
      }),
    ).toEqual({ web_commit_signoff_required: false });
  });
});

describe('org actions permissions', () => {
  test('normalises enabled/allowed/sha-pinning', () => {
    expect(
      normaliseOrgActionsPermissions({
        enabled_repositories: 'selected',
        allowed_actions: 'local_only',
        sha_pinning_required: true,
      }),
    ).toEqual({
      enabledRepositories: 'selected',
      allowedActions: 'local_only',
      shaPinningRequired: true,
    });
    expect(normaliseOrgActionsPermissions({})).toEqual({
      enabledRepositories: 'all',
      allowedActions: null,
      shaPinningRequired: false,
    });
  });

  test('patterns parse per line, deduped and capped', () => {
    expect(parseActionPatterns('actions/*\n\n actions/* \nmy-org/action@*\n')).toEqual([
      'actions/*',
      'my-org/action@*',
    ]);
  });
});

describe('secrets and audit', () => {
  test('actions name rule rejects GITHUB_ prefix and bad shapes', () => {
    expect(isValidActionsName('DEPLOY_KEY')).toBe(true);
    expect(isValidActionsName('GITHUB_TOKEN')).toBe(false);
    expect(isValidActionsName('9LIVES')).toBe(false);
    expect(isValidActionsName('has-dash')).toBe(false);
  });

  test('visibility normalises to all unless private/selected', () => {
    expect(normaliseSecretVisibility('selected')).toBe('selected');
    expect(normaliseSecretVisibility(undefined)).toBe('all');
  });

  test('audit phrase builds qualifiers and drops empties', () => {
    expect(buildAuditPhrase({ actor: 'octocat', action: 'repo.create', text: 'hello' })).toBe(
      'actor:octocat action:repo.create hello',
    );
    expect(buildAuditPhrase({})).toBe('');
  });

  test('audit entry summary flattens varying shapes', () => {
    const summary = summariseAuditEntry({
      action: 'org.update_member',
      actor: 'admin',
      user: 'member',
      '@timestamp': 1_700_000_000_000,
      repo: 'acme/widgets',
    });
    expect(summary.action).toBe('org.update_member');
    expect(summary.actor).toBe('admin');
    expect(summary.detail).toContain('user member');
    expect(summary.createdAt).toBe(new Date(1_700_000_000_000).toISOString());
  });
});

describe('saml state', () => {
  test('configured provider summarises with identity count', () => {
    const state = summariseSamlState({
      provider: { ssoUrl: 'https://idp.example.com/sso', issuer: 'idp' },
      externalIdentities: 3,
    });
    expect(state.configured).toBe(true);
    expect(state.summary).toContain('3 linked external identities');
  });

  test('missing provider is plainly not configured', () => {
    const state = summariseSamlState({ provider: null, externalIdentities: 0 });
    expect(state.configured).toBe(false);
    expect(state.summary).toContain('not configured');
  });
});
