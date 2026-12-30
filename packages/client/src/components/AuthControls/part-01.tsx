import { lazy } from 'react';
import { siApple, siGithub, siGoogle } from '@/lib/brand-icons';

// GitHub connect dialog loads on first open (perf budget).
export const GitHubConnectDialog = lazy(() =>
  import('@/components/GitHubConnectDialog').then((m) => ({ default: m.GitHubConnectDialog })),
);

export const TwoFactorDialog = lazy(() =>
  import('@/components/TwoFactorDialog').then((m) => ({ default: m.TwoFactorDialog })),
);

export const SessionsDialog = lazy(() =>
  import('@/components/SessionsDialog').then((m) => ({ default: m.SessionsDialog })),
);

export const providers = [
  { id: 'github', label: 'GitHub', icon: siGithub },
  { id: 'google', label: 'Google', icon: siGoogle },
  { id: 'apple', label: 'Apple', icon: siApple },
] as const;
