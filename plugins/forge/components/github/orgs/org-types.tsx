export type OrgTab = 'repos' | 'people' | 'teams' | 'outside' | 'invitations' | 'settings';

export type TeamPrivacy = 'closed' | 'secret';

export type RepoPermission = 'pull' | 'triage' | 'push' | 'maintain' | 'admin';

export const REPO_PERMISSIONS: RepoPermission[] = ['pull', 'triage', 'push', 'maintain', 'admin'];

export interface TeamSummary {
  id: number;
  slug: string;
  name: string;
  description: string | null;
  privacy: string | null;
  parentSlug: string | null;
}
