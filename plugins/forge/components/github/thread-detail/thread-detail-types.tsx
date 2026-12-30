export type ReviewEvent = 'COMMENT' | 'APPROVE' | 'REQUEST_CHANGES';

export type DiffSide = 'LEFT' | 'RIGHT';

export interface QueuedReviewComment {
  key: string;
  path: string;
  line: number;
  side: DiffSide;
  body: string;
}
