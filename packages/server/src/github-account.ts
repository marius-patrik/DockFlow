import {
  isArmoredGpgPublicKey,
  isValidEmail,
  parseSshPublicKey,
} from '@dockflow/client/lib/github-account';
import { githubSessionsHandoff } from '@dockflow/client/lib/github-sessions-handoff';
import { TRPCError } from '@trpc/server';
import { githubPersonalAccessTokensState } from '@dockflow/client/lib/github-pat/github-personal-access-tokens-state';
import { z } from 'zod';
import { githubClient, mapUser, runGithub } from './github';
import { getStoredGitHubConnection } from './github-auth';
import { protectedProcedure, providerAccessToken } from './procedure';

/**
 * GitHub account settings (parity slice 10, .agents/notes/requirements/github.md §1;
 * contract .agents/notes/plans/github-client.md): SSH authentication + signing
 * keys, GPG keys, email addresses (+ primary-email privacy), blocked
 * users, social accounts, and Sponsors state. Personal access tokens
 * and sessions/security-log have no user-token API, so
 * githubPersonalAccessTokens / githubSessions return the connected
 * host's pages for them instead of faking a list. Octokit
 * server-side; auto-MCP via the
 * integrations router spread in packages/server/src/trpc.ts.
 */

const loginInput = z.object({
  login: z
    .string()
    .trim()
    .min(1)
    .max(39)
    .regex(/^[A-Za-z0-9-]+$/, 'Invalid GitHub login'),
});
const keyIdInput = z.object({ id: z.number().int().positive() });

interface SponsorsData {
  viewer: {
    login: string;
    hasSponsorsListing: boolean;
    sponsors: {
      totalCount: number;
      nodes: Array<{ login: string; avatarUrl: string } | null>;
    };
    sponsoring: {
      totalCount: number;
      nodes: Array<{ login: string; avatarUrl: string } | null>;
    };
    sponsorshipsAsSponsor: {
      totalCount: number;
      nodes: Array<{
        tier: { name: string; monthlyPriceInDollars: number } | null;
        privacyLevel: string;
        createdAt: string;
        sponsorable: { login: string; avatarUrl: string } | null;
      } | null>;
    };
  };
}

/**
 * Connected host for web-only account pages. Verifies the connection
 * first (fail-closed: no connection, no state), then mirrors
 * githubClient's host choice: a linked provider token is github.com;
 * the stored device-flow/PAT connection carries its host.
 */
async function connectedGithubHostname(headers: Headers, userId: string): Promise<string> {
  await githubClient(headers, userId);
  try {
    await providerAccessToken(headers, 'github');
    return 'github.com';
  } catch {
    return (await getStoredGitHubConnection(userId))?.hostname ?? 'github.com';
  }
}

export const githubAccountProcedures = {
  githubSshKeys: protectedProcedure.query(async ({ ctx }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const [auth, signing] = await runGithub(() =>
      Promise.all([
        octokit.rest.users.listPublicSshKeysForAuthenticatedUser({ per_page: 100 }),
        octokit.rest.users.listSshSigningKeysForAuthenticatedUser({ per_page: 100 }),
      ]),
    );
    const map = (key: (typeof auth.data)[number], kind: 'authentication' | 'signing') => ({
      id: key.id,
      title: key.title,
      key: key.key,
      kind,
      createdAt: 'created_at' in key ? (key.created_at ?? null) : null,
      lastUsed: 'last_used' in key ? (key.last_used ?? null) : null,
      readOnly: 'read_only' in key ? Boolean(key.read_only) : false,
    });
    return [
      ...auth.data.map((key) => map(key, 'authentication')),
      ...signing.data.map((key) => map(key as (typeof auth.data)[number], 'signing')),
    ];
  }),

  githubAddSshKey: protectedProcedure
    .input(
      z.object({
        title: z.string().trim().min(1).max(255),
        key: z.string().trim().min(40).max(16_384),
        kind: z.enum(['authentication', 'signing']).default('authentication'),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (!parseSshPublicKey(input.key)) {
        throw new Error('That does not look like an OpenSSH public key (type + base64 blob).');
      }
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const data = await runGithub(async () => {
        const response =
          input.kind === 'signing'
            ? await octokit.rest.users.createSshSigningKeyForAuthenticatedUser({
                title: input.title,
                key: input.key,
              })
            : await octokit.rest.users.createPublicSshKeyForAuthenticatedUser({
                title: input.title,
                key: input.key,
              });
        return response.data;
      });
      return { id: data.id, title: data.title };
    }),

  githubDeleteSshKey: protectedProcedure
    .input(keyIdInput.extend({ kind: z.enum(['authentication', 'signing']) }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        input.kind === 'signing'
          ? octokit.rest.users.deleteSshSigningKeyForAuthenticatedUser({
              ssh_signing_key_id: input.id,
            })
          : octokit.rest.users.deletePublicSshKeyForAuthenticatedUser({ key_id: input.id }),
      );
      return { deleted: true };
    }),

  githubGpgKeys: protectedProcedure.query(async ({ ctx }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const { data } = await runGithub(() =>
      octokit.rest.users.listGpgKeysForAuthenticatedUser({ per_page: 100 }),
    );
    return data.map((key) => ({
      id: key.id,
      name: key.name ?? '',
      keyId: key.key_id,
      fingerprint: (key as { fingerprint?: string }).fingerprint ?? '',
      canSign: Boolean(key.can_sign),
      canEncryptComms: Boolean(key.can_encrypt_comms),
      canEncryptStorage: Boolean(key.can_encrypt_storage),
      canCertify: Boolean(key.can_certify),
      createdAt: key.created_at ?? null,
      expiresAt: key.expires_at ?? null,
      emails: (key.emails ?? []).map((email) => ({
        email: email.email,
        verified: Boolean(email.verified),
      })),
      subkeys: (key.subkeys ?? []).length,
    }));
  }),

  githubAddGpgKey: protectedProcedure
    .input(z.object({ armoredPublicKey: z.string().trim().min(100).max(65_536) }))
    .mutation(async ({ ctx, input }) => {
      if (!isArmoredGpgPublicKey(input.armoredPublicKey)) {
        throw new Error('Paste an armored PGP public key block (never a private key).');
      }
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.users.createGpgKeyForAuthenticatedUser({
          armored_public_key: input.armoredPublicKey,
        }),
      );
      return { id: data.id, keyId: data.key_id };
    }),

  githubDeleteGpgKey: protectedProcedure.input(keyIdInput).mutation(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    await runGithub(() =>
      octokit.rest.users.deleteGpgKeyForAuthenticatedUser({ gpg_key_id: input.id }),
    );
    return { deleted: true };
  }),

  githubEmails: protectedProcedure.query(async ({ ctx }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const { data } = await runGithub(() =>
      octokit.rest.users.listEmailsForAuthenticatedUser({ per_page: 100 }),
    );
    return data.map((email) => ({
      email: email.email,
      primary: Boolean(email.primary),
      verified: Boolean(email.verified),
      visibility: email.visibility ?? null,
    }));
  }),

  githubAddEmail: protectedProcedure
    .input(z.object({ email: z.string().trim().max(254) }))
    .mutation(async ({ ctx, input }) => {
      if (!isValidEmail(input.email)) throw new Error('That email address is not valid.');
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.users.addEmailForAuthenticatedUser({ emails: [input.email] }),
      );
      return data.map((email) => ({ email: email.email, verified: Boolean(email.verified) }));
    }),

  githubDeleteEmail: protectedProcedure
    .input(z.object({ email: z.string().trim().max(254) }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.users.deleteEmailForAuthenticatedUser({ emails: [input.email] }),
      );
      return { deleted: true };
    }),

  githubSetPrimaryEmailVisibility: protectedProcedure
    .input(z.object({ private: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.users.setPrimaryEmailVisibilityForAuthenticatedUser({
          visibility: input.private ? 'private' : 'public',
        }),
      );
      return data.map((email) => ({
        email: email.email,
        primary: Boolean(email.primary),
        visibility: email.visibility ?? null,
      }));
    }),

  githubBlockedUsers: protectedProcedure.query(async ({ ctx }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const { data } = await runGithub(() =>
      octokit.rest.users.listBlockedByAuthenticatedUser({ per_page: 100 }),
    );
    return data.map((user) => mapUser(user)).filter(Boolean);
  }),

  githubBlockUser: protectedProcedure.input(loginInput).mutation(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    await runGithub(() => octokit.rest.users.block({ username: input.login }));
    return { blocked: input.login };
  }),

  githubUnblockUser: protectedProcedure.input(loginInput).mutation(async ({ ctx, input }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    await runGithub(() => octokit.rest.users.unblock({ username: input.login }));
    return { unblocked: input.login };
  }),

  githubSocialAccounts: protectedProcedure.query(async ({ ctx }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const { data } = await runGithub(() =>
      octokit.rest.users.listSocialAccountsForAuthenticatedUser({ per_page: 100 }),
    );
    return data.map((account) => ({ provider: account.provider, url: account.url }));
  }),

  githubAddSocialAccount: protectedProcedure
    .input(z.object({ url: z.string().trim().url().max(2048) }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      const { data } = await runGithub(() =>
        octokit.rest.users.addSocialAccountForAuthenticatedUser({
          account_urls: [input.url],
        }),
      );
      return data.map((account) => ({ provider: account.provider, url: account.url }));
    }),

  githubDeleteSocialAccount: protectedProcedure
    .input(z.object({ url: z.string().trim().url().max(2048) }))
    .mutation(async ({ ctx, input }) => {
      const octokit = await githubClient(ctx.headers, ctx.session.user.id);
      await runGithub(() =>
        octokit.rest.users.deleteSocialAccountForAuthenticatedUser({
          account_urls: [input.url],
        }),
      );
      return { deleted: true };
    }),

  /**
   * Sessions / security log (PLAN row 58): GitHub has no user-token
   * API for either, so this returns the connected host's own pages
   * (github.com or GHES) to open, listing/revoke explicitly
   * web-only. Host resolution mirrors githubClient's choice in one
   * pass — linked provider token is github.com, else the stored
   * device-flow connection carries its host — and fails closed
   * when neither exists instead of defaulting to github.com.
   * Connection presence is checked; token validity is not
   * live-verified (the handoff pages are where a stale session
   * gets revoked, so they must stay reachable).
   */
  githubSessions: protectedProcedure.query(async ({ ctx }) => {
    try {
      await providerAccessToken(ctx.headers, 'github');
      return githubSessionsHandoff({ kind: 'provider' });
    } catch (error) {
      const stored = await getStoredGitHubConnection(ctx.session.user.id);
      if (!stored) {
        throw new TRPCError({
          code: 'PRECONDITION_FAILED',
          message:
            'GitHub is not connected. Use Connect GitHub (device code) or link GitHub from the account menu.',
          cause: error,
        });
      }
      return githubSessionsHandoff({ kind: 'stored', hostname: stored.hostname });
    }
  }),

  /**
   * Personal access tokens (PLAN row 57): GitHub has no user-token
   * API to list/create/revoke PATs, so this verifies the connection
   * and returns the honest refusal state with the connected host's
   * classic + fine-grained token pages. No token material is read
   * or returned.
   */
  githubPersonalAccessTokens: protectedProcedure.query(async ({ ctx }) => {
    const hostname = await connectedGithubHostname(ctx.headers, ctx.session.user.id);
    return githubPersonalAccessTokensState(hostname);
  }),

  /** Sponsors: who you sponsor (with tier), your sponsors, listing state. */
  githubSponsors: protectedProcedure.query(async ({ ctx }) => {
    const octokit = await githubClient(ctx.headers, ctx.session.user.id);
    const data = await runGithub(() =>
      octokit.graphql<SponsorsData>(
        `query {
          viewer {
            login
            hasSponsorsListing
            sponsors(first: 50) { totalCount nodes { ... on User { login avatarUrl } ... on Organization { login avatarUrl } } }
            sponsoring(first: 50) { totalCount nodes { ... on User { login avatarUrl } ... on Organization { login avatarUrl } } }
            sponsorshipsAsSponsor(first: 50, includePrivate: true) {
              totalCount
              nodes {
                tier { name monthlyPriceInDollars }
                privacyLevel
                createdAt
                sponsorable { ... on User { login avatarUrl } ... on Organization { login avatarUrl } }
              }
            }
          }
        }`,
      ),
    );
    const viewer = data.viewer;
    return {
      login: viewer.login,
      hasSponsorsListing: viewer.hasSponsorsListing,
      sponsorsTotal: viewer.sponsors.totalCount,
      sponsors: (viewer.sponsors.nodes ?? []).filter(Boolean),
      sponsoringTotal: viewer.sponsoring.totalCount,
      sponsoring: (viewer.sponsorshipsAsSponsor.nodes ?? [])
        .filter((node): node is NonNullable<typeof node> => Boolean(node))
        .map((node) => ({
          login: node.sponsorable?.login ?? '',
          avatarUrl: node.sponsorable?.avatarUrl ?? '',
          tierName: node.tier?.name ?? '',
          monthlyPriceInDollars: node.tier?.monthlyPriceInDollars ?? null,
          privacyLevel: node.privacyLevel,
          createdAt: node.createdAt,
        })),
    };
  }),
};
