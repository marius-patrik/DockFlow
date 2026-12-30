export interface ProjectFieldOption {
  id: string;
  name: string;
  color: string;
  description: string;
}

export interface ProjectIteration {
  id: string;
  title: string;
  startDate: string;
  duration: number;
}

export interface ProjectField {
  id: string;
  name: string;
  /** TEXT | NUMBER | DATE | SINGLE_SELECT | ITERATION | TITLE | ASSIGNEES | LABELS | MILESTONE | REPOSITORY | … */
  dataType: string;
  options: ProjectFieldOption[];
  iterations: ProjectIteration[];
}

export interface ProjectFieldValue {
  fieldId: string;
  fieldName: string;
  dataType: string;
  /** Display text for table/board cells ('' when unset). */
  display: string;
  text: string | null;
  number: number | null;
  date: string | null;
  optionId: string | null;
  iterationId: string | null;
}

export interface ProjectItemContent {
  kind: 'issue' | 'pull' | 'draft' | 'redacted';
  /** Node id of the issue/PR/draft (null for redacted items). */
  contentId: string | null;
  title: string;
  body: string;
  number: number | null;
  state: string;
  repo: string | null;
  url: string;
  assignees: Array<{ login: string; avatarUrl: string }>;
  labels: Array<{ name: string; color: string }>;
}

export interface ProjectItem {
  id: string;
  type: string;
  isArchived: boolean;
  content: ProjectItemContent;
  fieldValues: ProjectFieldValue[];
}

export interface ProjectSummary {
  id: string;
  number: number;
  title: string;
  shortDescription: string;
  closed: boolean;
  public: boolean;
  template: boolean;
  url: string;
  ownerLogin: string;
  ownerType: string;
  updatedAt: string;
  itemCount: number;
}

export const OPTION_COLORS = [
  'GRAY',
  'BLUE',
  'GREEN',
  'YELLOW',
  'ORANGE',
  'RED',
  'PINK',
  'PURPLE',
] as const;

/**
 * Parse the field-editor textarea: one option per line, optionally
 * `Name | description`. Blank lines and duplicate names drop out;
 * colours cycle through GitHub's option palette.
 */
export type ProjectOptionColor = (typeof OPTION_COLORS)[number];

export interface ProjectColumn {
  key: string;
  label: string;
  color: string;
  items: ProjectItem[];
}
export { fieldValueOf } from '../../../packages/lib/src/github-projects';
export { boardGroupField } from '../../../packages/lib/src/github-projects';
export { groupItemsBySingleSelect } from '../../../packages/lib/src/github-projects';
export { parseSingleSelectOptions } from '../../../packages/lib/src/github-projects';
export { projectProgress } from '../../../packages/lib/src/github-projects';
export { roadmapBuckets } from '../../../packages/lib/src/github-projects';
export { roadmapField } from '../../../packages/lib/src/github-projects';
export { filterProjectItems } from '../../../packages/lib/src/github-projects';
