export interface MultiStepFlowStep {
  id: string;
  label: string;
}

export type MultiStepFlowStepState = 'done' | 'current' | 'upcoming';

export interface MultiStepFlowProgress {
  /** 1-based position of the current step. */
  current: number;
  total: number;
  /** 0–100, share of steps reached including the current one. */
  percent: number;
  canGoBack: boolean;
  isLast: boolean;
  states: Array<{ id: string; label: string; state: MultiStepFlowStepState }>;
}

export interface MultiStepFlowSummaryRow {
  label: string;
  value: string;
}
