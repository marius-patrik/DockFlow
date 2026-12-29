import { describe, expect, test } from 'bun:test';
import { flowProgress } from '../../../packages/client/src/lib/multi-step-flow/flow-progress';
import { flowSummaryRows } from '../../../packages/client/src/lib/multi-step-flow/flow-summary-rows';
import { githubConnectStepId } from '../../../packages/client/src/lib/multi-step-flow/github-connect-step-id';
import { previousStepId } from '../../../packages/client/src/lib/multi-step-flow/previous-step-id';

const steps = [
  { id: 'password', label: 'Password' },
  { id: 'authenticator', label: 'Authenticator' },
  { id: 'backup-codes', label: 'Backup codes' },
];

describe('flowProgress', () => {
  test('middle step reports position, percent and step states', () => {
    const progress = flowProgress(steps, 'authenticator');
    expect(progress.current).toBe(2);
    expect(progress.total).toBe(3);
    expect(progress.percent).toBe(67);
    expect(progress.canGoBack).toBe(true);
    expect(progress.isLast).toBe(false);
    expect(progress.states.map((step) => step.state)).toEqual(['done', 'current', 'upcoming']);
  });

  test('first step cannot go back and last step completes the bar', () => {
    expect(flowProgress(steps, 'password').canGoBack).toBe(false);
    const last = flowProgress(steps, 'backup-codes');
    expect(last.percent).toBe(100);
    expect(last.isLast).toBe(true);
  });

  test('unknown saved step reads as the first step', () => {
    const progress = flowProgress(steps, 'gone');
    expect(progress.current).toBe(1);
    expect(progress.states[0]?.state).toBe('current');
  });
});

describe('previousStepId', () => {
  test('back returns to the previous step in flow order', () => {
    expect(previousStepId(steps, 'backup-codes')).toBe('authenticator');
    expect(previousStepId(steps, 'authenticator')).toBe('password');
    expect(previousStepId(steps, 'password')).toBeNull();
  });
});

describe('flowSummaryRows', () => {
  test('keeps real consequences in order, trimmed, one row per label', () => {
    expect(
      flowSummaryRows([
        { label: 'Sign-in', value: ' Authenticator code ' },
        { label: 'Backup codes', value: '10 generated' },
        { label: 'Sign-in', value: 'duplicate' },
        { label: 'Empty', value: '  ' },
        { label: 'Missing', value: null },
      ]),
    ).toEqual([
      { label: 'Sign-in', value: 'Authenticator code' },
      { label: 'Backup codes', value: '10 generated' },
    ]);
  });
});

describe('githubConnectStepId', () => {
  const connectSteps = [
    { id: 'host', label: 'Choose host' },
    { id: 'code', label: 'Enter code' },
    { id: 'connected', label: 'Connected' },
  ];

  test('server states land on their flow step', () => {
    expect(githubConnectStepId('not-connected')).toBe('host');
    expect(githubConnectStepId('expired')).toBe('host');
    expect(githubConnectStepId('error')).toBe('host');
    expect(githubConnectStepId('starting')).toBe('code');
    expect(githubConnectStepId('pending')).toBe('code');
    expect(githubConnectStepId('connected')).toBe('connected');
  });

  test('code step shows progress and Back returns to the host step', () => {
    const progress = flowProgress(connectSteps, githubConnectStepId('pending'));
    expect(progress.current).toBe(2);
    expect(progress.total).toBe(3);
    expect(progress.canGoBack).toBe(true);
    expect(previousStepId(connectSteps, githubConnectStepId('pending'))).toBe('host');
  });

  test('connected step completes the flow', () => {
    const progress = flowProgress(connectSteps, githubConnectStepId('connected'));
    expect(progress.percent).toBe(100);
    expect(progress.isLast).toBe(true);
    expect(progress.states.map((step) => step.state)).toEqual(['done', 'done', 'current']);
  });

  test('summary before connecting lists host, authorisation and token', () => {
    expect(
      flowSummaryRows([
        { label: 'Host', value: 'github.example.com' },
        { label: 'Authorisation', value: 'One-time device code' },
        { label: 'Token', value: 'Stored encrypted on the server' },
      ]),
    ).toHaveLength(3);
  });
});
