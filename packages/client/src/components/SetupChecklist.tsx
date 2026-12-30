import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import {
  Check,
  ChevronRight,
  FolderOpen,
  Github,
  LayoutGrid,
  Lock,
  Sparkles,
} from '@/components/AnimatedIcon';
import { Button } from '@/components/ui/button';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { useSession } from '@/lib/auth-client';
import { openPanel } from '@/lib/layout';
import { requestSettingsTab } from '@/lib/palette/settings-tab-request';
import { useTRPC } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';

/**
 * First-run setup checklist (UX P0 §1, contract
 * .agents/plans/ux-p0-phase1.md). Lives on the empty workspace; each step
 * deep-links to its surface and marks itself visited. Progress and
 * dismissal persist in localStorage across reload and sign-in; the
 * account step completes automatically with a session. Account,
 * GitHub and AI steps complete from the server `setup.status` query
 * (.agents/requirements/setup-state.md) — visited state only covers the steps
 * the server cannot observe (profile, first open). Painted surface is
 * the --setup-* theme vars (.agents/plans/setup-panel-redesign.md):
 * profiles restyle it with data only. Flat list: no outer card surface
 * by default (transparent --setup-background/border/shadow); the
 * --setup-checklist-* geometry vars remain as fallbacks. Embedded in a
 * dialog the dialog title is the heading, so the checklist heading is
 * suppressed.
 */

/** Shared setup.status query (checklist + setup-status shell element). */
export function useSetupStatus() {
  const trpc = useTRPC();
  return useQuery({ ...trpc.setup.status.queryOptions(), staleTime: 30_000 });
}
export const STORAGE_KEY = 'dockflow.setup-checklist.v1';

export const SETUP_CHECKLIST_CHANGED_EVENT = 'dockflow:setup-checklist-changed';

export interface ChecklistState {
  done: string[];
  dismissed: boolean;
}
export { SetupChecklist } from './setup-checklist';
