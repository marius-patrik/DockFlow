import type { A11yMetadata, A11ySeverity } from './accessibility-model';

export interface StructureNode {
  tag: string;
  text?: string;
  alt?: string;
  lang?: string;
  children?: StructureNode[];
}

export interface CaptionCue {
  startSeconds: number;
  endSeconds: number;
  text: string;
}

export type AnnouncementEvent =
  | { kind: 'selection'; text: string }
  | { kind: 'formatting'; description: string }
  | { kind: 'comment'; author: string; text: string }
  | { kind: 'revision'; description: string }
  | { kind: 'field-result'; instruction: string; result: string }
  | { kind: 'check-complete'; errors: number; warnings: number; tips: number };

export interface A11yIssue {
  id: string;
  rule: string;
  severity: A11ySeverity;
  title: string;
  guidance: string;
  targetLabel: string;
  blockIndex: number;
  path: number[] | null;
}

export interface A11yReport {
  issues: A11yIssue[];
  summary: { errors: number; warnings: number; tips: number; score: number };
  metadata: A11yMetadata;
}

export const VAGUE_LINK_TEXT = new Set([
  'click here',
  'here',
  'link',
  'this',
  'more',
  'read more',
  'go',
  'info',
]);
