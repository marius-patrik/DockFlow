/**
 * Document §8 Mailings — step-by-step Mail Merge Wizard state machine
 * (.agents/notes/requirements/document-mailings.md). Pure and
 * junk-tolerant: the six Word steps in order, named blockers for
 * leaving each step, back/free navigation to already-visited steps,
 * and finish readiness. The bar previously allowed jumping to any
 * step with no recipients or merge fields at all.
 */

import { MERGE_KINDS, type MergeKind, WIZARD_STEPS } from './mailings';

export type WizardStep = (typeof WIZARD_STEPS)[number];

export interface MailMergeWizardState {
  kind: MergeKind;
  step: WizardStep;
  /** Furthest step reached; steps up to here are freely revisitable. */
  furthestStep: WizardStep;
}

/** Facts the wizard gates on; junk counts read as zero (fail-closed). */
export interface WizardContext {
  recipientCount?: unknown;
  includedCount?: unknown;
  mergeFieldCount?: unknown;
  /** Only an explicit false blocks; undefined means the current document. */
  hasStartingDocument?: unknown;
}

const stepIndex = (step: WizardStep) => WIZARD_STEPS.indexOf(step);

const count = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;

function asStep(value: unknown): WizardStep {
  return (WIZARD_STEPS as readonly string[]).includes(value as string)
    ? (value as WizardStep)
    : WIZARD_STEPS[0];
}

export function normalizeWizardState(value: unknown): MailMergeWizardState {
  const raw = (value ?? {}) as Partial<MailMergeWizardState>;
  const kind = MERGE_KINDS.includes(raw.kind as MergeKind) ? (raw.kind as MergeKind) : 'letters';
  const step = asStep(raw.step);
  const furthest = asStep(raw.furthestStep);
  return {
    kind,
    step,
    furthestStep: stepIndex(furthest) >= stepIndex(step) ? furthest : step,
  };
}

export function setWizardKind(state: MailMergeWizardState, kind: unknown): MailMergeWizardState {
  const next = normalizeWizardState(state);
  return MERGE_KINDS.includes(kind as MergeKind) ? { ...next, kind: kind as MergeKind } : next;
}

/**
 * Named reasons the current step cannot be left yet; empty means Next
 * is allowed. A normal document is not a merge, so recipient and
 * merge-field gates do not apply to it.
 */
export function wizardBlockers(state: MailMergeWizardState, context: WizardContext = {}): string[] {
  const { kind, step } = normalizeWizardState(state);
  const blockers: string[] = [];
  if (step === 'starting-document' && context.hasStartingDocument === false)
    blockers.push('no-starting-document');
  if (kind !== 'normal') {
    if (step === 'recipients') {
      if (count(context.recipientCount) === 0) blockers.push('no-recipients');
      else if (count(context.includedCount) === 0) blockers.push('no-included-recipients');
    }
    if (step === 'write-letter' && count(context.mergeFieldCount) === 0)
      blockers.push('no-merge-fields');
    // Recipients can be excluded while previewing; recheck before finish.
    if (step === 'preview' && count(context.includedCount) === 0)
      blockers.push('no-included-recipients');
  }
  return blockers;
}

export interface WizardMove {
  state: MailMergeWizardState;
  moved: boolean;
  blockers: string[];
}

export function wizardAdvance(
  state: MailMergeWizardState,
  context: WizardContext = {},
): WizardMove {
  const current = normalizeWizardState(state);
  const index = stepIndex(current.step);
  if (index >= WIZARD_STEPS.length - 1)
    return { state: current, moved: false, blockers: ['already-at-finish'] };
  const blockers = wizardBlockers(current, context);
  if (blockers.length > 0) return { state: current, moved: false, blockers };
  const step = WIZARD_STEPS[index + 1] as WizardStep;
  return {
    state: {
      ...current,
      step,
      furthestStep: stepIndex(step) > stepIndex(current.furthestStep) ? step : current.furthestStep,
    },
    moved: true,
    blockers: [],
  };
}

export function wizardBack(state: MailMergeWizardState): MailMergeWizardState {
  const current = normalizeWizardState(state);
  const index = stepIndex(current.step);
  return index === 0 ? current : { ...current, step: WIZARD_STEPS[index - 1] as WizardStep };
}

/**
 * Jump to a step: visited steps (up to furthest) are free; a forward
 * jump walks each intermediate step's gate and stops, unmoved past
 * it, at the first blocked step.
 */
export function wizardGoTo(
  state: MailMergeWizardState,
  target: unknown,
  context: WizardContext = {},
): WizardMove {
  const current = normalizeWizardState(state);
  const goal = asStep(target);
  if (stepIndex(goal) <= stepIndex(current.furthestStep))
    return { state: { ...current, step: goal }, moved: goal !== current.step, blockers: [] };
  let walk: MailMergeWizardState = { ...current, step: current.furthestStep };
  while (stepIndex(walk.step) < stepIndex(goal)) {
    const next = wizardAdvance(walk, context);
    if (!next.moved)
      return { state: walk, moved: walk.step !== current.step, blockers: next.blockers };
    walk = next.state;
  }
  return { state: walk, moved: true, blockers: [] };
}

export function wizardProgress(state: MailMergeWizardState): {
  current: number;
  total: number;
  percent: number;
  completedSteps: WizardStep[];
} {
  const current = normalizeWizardState(state);
  const index = stepIndex(current.step);
  return {
    current: index + 1,
    total: WIZARD_STEPS.length,
    percent: Math.round(((index + 1) / WIZARD_STEPS.length) * 100),
    completedSteps: WIZARD_STEPS.slice(0, stepIndex(current.furthestStep)),
  };
}

/** Finish & merge may run only from the finish step with gates met. */
export function wizardFinishReady(
  state: MailMergeWizardState,
  context: WizardContext = {},
): { ready: boolean; blockers: string[] } {
  const current = normalizeWizardState(state);
  const blockers: string[] = [];
  if (current.step !== 'finish') blockers.push('not-at-finish');
  if (current.kind !== 'normal') {
    if (count(context.includedCount) === 0) blockers.push('no-included-recipients');
    if (count(context.mergeFieldCount) === 0) blockers.push('no-merge-fields');
  }
  return { ready: blockers.length === 0, blockers };
}
