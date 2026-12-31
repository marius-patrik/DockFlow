import { type SmokeControl, type SmokeDecision, UNSAFE } from './client-smoke-plan';

export function classifySmokeControl(control: SmokeControl): SmokeDecision {
  const label = control.label.trim();
  if (control.smokeOptOut) return { click: false, reason: 'data-smoke="skip" opt-out' };
  if (control.visible === false) return { click: false, reason: 'not visible' };
  if (control.disabled) return { click: false, reason: 'disabled' };
  if (control.type === 'submit') return { click: false, reason: 'submit button' };
  if (!label) return { click: false, reason: 'unlabelled control' };
  const unsafe = label.match(UNSAFE)?.[0];
  if (unsafe) return { click: false, reason: `unsafe verb "${unsafe.toLowerCase()}"` };
  return { click: true };
}
