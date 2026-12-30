import { DESKTOP_RUNNER, UBUNTU_RUNNER } from './ci-changes';

/**
 * Pure desktop-pool route (Typecheck/Lint/Format/Dead code): desktop only when opted in, runner online,
 * and head non-fork; ubuntu otherwise (fail-safe fallback).
 */
export function desktopRunner(input: {
  variable: string | undefined;
  eventName: string | undefined;
  headRepo: string | undefined;
  repository: string | undefined;
  runnerOnline: boolean;
}): { labels: string[]; reason: string } {
  if (input.variable !== 'true')
    return { labels: UBUNTU_RUNNER, reason: 'DOCKFLOW_DESKTOP_RUNNER is not true' };
  if (input.eventName === 'pull_request' && input.headRepo !== input.repository)
    return { labels: UBUNTU_RUNNER, reason: 'fork head never runs on the desktop' };
  if (!input.runnerOnline)
    return { labels: UBUNTU_RUNNER, reason: 'desktop runner offline/unreachable: ubuntu fallback' };
  return { labels: DESKTOP_RUNNER, reason: 'desktop runner online and opted in' };
}
