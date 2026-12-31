export const PACKAGE_TYPES = ['npm', 'maven', 'rubygems', 'docker', 'nuget', 'container'] as const;

export type GitHubPackageType = (typeof PACKAGE_TYPES)[number];

export interface CommitActivityWeek {
  weekStart: number; // unix seconds
  total: number;
  days: number[]; // Sunday..Saturday
}

export interface CodeFrequencyWeek {
  weekStart: number;
  additions: number;
  deletions: number; // negative from the API, normalised positive here
}

export const PUNCH_CARD_DAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export interface TrafficPoint {
  timestamp: string;
  count: number;
  uniques: number;
}

export interface PackageSummaryLike {
  name: string;
  packageType: string;
  visibility: string;
  repository: string | null;
  updatedAt: string | null;
}
export { barHeights } from '../../../packages/lib/src/github-insights';
export { filterPackages } from '../../../packages/lib/src/github-insights';
