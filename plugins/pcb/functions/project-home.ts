import type { ProjectFileEntry } from './project';
import type { ProjectTemplate } from './project-templates';
import type { TitleBlockFields } from './schematic-graphics';

export const RECENT_PROJECT_CAP = 20;

export type ProjectTreeGroupId = 'sheets' | 'board' | 'libraries' | 'outputs' | 'project' | 'other';

export interface ProjectTreeGroup {
  id: ProjectTreeGroupId;
  entries: ProjectFileEntry[];
}

export const GROUP_OF_KIND: Record<ProjectFileEntry['kind'], ProjectTreeGroupId> = {
  schematic: 'sheets',
  board: 'board',
  'symbol-library': 'libraries',
  footprint: 'libraries',
  'design-rules': 'libraries',
  worksheet: 'libraries',
  output: 'outputs',
  project: 'project',
  'project-local': 'project',
  notes: 'project',
  other: 'other',
};

export const GROUP_ORDER: ProjectTreeGroupId[] = [
  'sheets',
  'board',
  'libraries',
  'outputs',
  'project',
  'other',
];

export interface TemplatePreview {
  /** Outline rect in a normalised 100×100 preview box. */
  outline: { x: number; y: number; width: number; height: number };
  /** Corner mounting holes, same normalised space. */
  holes: Array<{ x: number; y: number; r: number }>;
}

export interface TemplateCard {
  template: ProjectTemplate;
  source: 'builtin' | 'user';
  areaMm2: number;
  aspectRatio: number;
  preview: TemplatePreview;
}

export interface ScannedUserTemplate {
  directory: string;
  template: ProjectTemplate;
  hasIcon: boolean;
  hasInfo: boolean;
  fileCount: number;
}

export interface UserTemplateScan {
  templates: ScannedUserTemplate[];
  errors: Array<{ directory: string; message: string }>;
}

export interface TitleBlockEdit {
  paper?: string;
  portrait?: boolean;
  marginsMm?: number;
  titleBlock?: Partial<TitleBlockFields>;
}
