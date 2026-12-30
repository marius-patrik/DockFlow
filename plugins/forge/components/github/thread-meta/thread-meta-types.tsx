import type { GitHubUserRef } from '../shared';

export const REACTIONS: Array<[string, string]> = [
  ['+1', '👍'],
  ['-1', '👎'],
  ['laugh', '😄'],
  ['hooray', '🎉'],
  ['confused', '😕'],
  ['heart', '❤️'],
  ['rocket', '🚀'],
  ['eyes', '👀'],
];

export interface ThreadMetaProps {
  owner: string;
  repo: string;
  number: number;
  kind: 'issue' | 'pull';
  labels: Array<{ name: string; color: string }>;
  assignees: Array<GitHubUserRef | null>;
  milestoneTitle: string | null;
  locked: boolean;
  draft?: boolean;
  merged?: boolean;
}
