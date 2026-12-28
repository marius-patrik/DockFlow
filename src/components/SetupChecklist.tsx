import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Check, ChevronRight } from '@/components/AnimatedIcon';
import { Button } from '@/components/ui/button';
import { useSession } from '@/lib/auth-client';
import { openPanel } from '@/lib/layout';
import { useTRPC } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';

/**
 * First-run setup checklist (UX P0 §1, contract
 * docs/plans/ux-p0-phase1.md). Lives on the empty workspace; each step
 * deep-links to its surface and marks itself visited. Progress and
 * dismissal persist in localStorage across reload and sign-in; the
 * account step completes automatically with a session. Account,
 * GitHub and AI steps complete from the server `setup.status` query
 * (docs/plans/setup-state.md) — visited state only covers the steps
 * the server cannot observe (profile, first open). Flat list: no
 * outer card surface — width/spacing are `--setup-checklist-*`
 * theme vars (registry + index.css defaults).
 */

/** Shared setup.status query (checklist + setup-status shell element). */
export function useSetupStatus() {
  const trpc = useTRPC();
  return useQuery({ ...trpc.setup.status.queryOptions(), staleTime: 30_000 });
}
const STORAGE_KEY = 'dockflow.setup-checklist.v1';

interface ChecklistState {
  done: string[];
  dismissed: boolean;
}

function loadState(): ChecklistState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ChecklistState>;
      return {
        done: Array.isArray(parsed.done) ? parsed.done.filter((id) => typeof id === 'string') : [],
        dismissed: parsed.dismissed === true,
      };
    }
  } catch {
    // Corrupt storage resets to a fresh checklist.
  }
  return { done: [], dismissed: false };
}

function saveState(state: ChecklistState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage full/blocked: checklist still works for the session.
  }
}

export function SetupChecklist({ embedded = false }: { embedded?: boolean } = {}) {
  const { data: session } = useSession();
  const setAuthDialogOpen = useAppStore((state) => state.setAuthDialogOpen);
  const [state, setState] = useState<ChecklistState>(loadState);
  const setup = useSetupStatus();
  const serverItem = (id: string) => setup.data?.items.find((item) => item.id === id);

  const update = (next: ChecklistState) => {
    setState(next);
    saveState(next);
  };
  const visit = (id: string, action: () => void) => {
    if (!state.done.includes(id)) update({ ...state, done: [...state.done, id] });
    action();
  };

  const steps: { id: string; label: string; hint: string; action: () => void }[] = [
    {
      id: 'account',
      label: session ? `Signed in as ${session.user.email}` : 'Create your account',
      hint: 'Syncs your workspace, settings and keychain across devices.',
      action: () => {
        if (!session) setAuthDialogOpen(true);
      },
    },
    {
      id: 'profile',
      label: 'Pick a profile and theme',
      hint: 'Dockflow, VS Code, Claude, ChatGPT, macOS or Windows — switch any time.',
      action: () => openPanel('settings'),
    },
    {
      id: 'github',
      label: 'Connect GitHub',
      hint:
        serverItem('github')?.detail ??
        'Browse repos, issues and pull requests without leaving Dockflow.',
      action: () => openPanel('github'),
    },
    {
      id: 'ai',
      label: 'Add an AI provider',
      hint: serverItem('chat')?.detail ?? 'Chat with any model through the built-in gateway.',
      action: () => openPanel('chat'),
    },
    {
      id: 'first',
      label: 'Open your first file, chat or document',
      hint: 'Everything lives in tabs you can split, float and rearrange.',
      action: () => openPanel('files'),
    },
  ];
  const isDone = (id: string) =>
    state.done.includes(id) ||
    (id === 'account' && !!session) ||
    (id === 'github' && serverItem('github')?.state === 'ok') ||
    (id === 'ai' && serverItem('chat')?.state === 'ok');
  const doneCount = steps.filter((step) => isDone(step.id)).length;

  if (state.dismissed) {
    return (
      <Button
        variant="ghost"
        size="sm"
        className="pointer-events-auto text-muted-foreground"
        onClick={() => update({ ...state, dismissed: false })}
      >
        Setup checklist ({doneCount}/{steps.length})
      </Button>
    );
  }

  return (
    <section
      aria-label="Setup checklist"
      data-setup-checklist
      className="pointer-events-auto flex w-full max-w-[var(--setup-checklist-max-width)] flex-col gap-[var(--setup-checklist-gap)] text-left"
    >
      <div className="flex items-center justify-between gap-2">
        {/* Embedded in a dialog: its title is the heading (no duplicate). */}
        {embedded ? <span /> : <h2 className="text-sm font-semibold">Get set up</h2>}
        <span className="text-xs text-muted-foreground">
          {doneCount} of {steps.length} done
        </span>
      </div>
      <div
        className="h-1.5 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-valuenow={doneCount}
        aria-valuemin={0}
        aria-valuemax={steps.length}
        aria-label="Setup progress"
      >
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-(--motion-duration-base)"
          style={{ width: `${(doneCount / steps.length) * 100}%` }}
        />
      </div>
      <ol className="flex flex-col">
        {steps.map((step) => {
          const done = isDone(step.id);
          return (
            <li key={step.id}>
              <button
                type="button"
                onClick={() => visit(step.id, step.action)}
                className="flex w-full items-center gap-2.5 rounded-lg px-2 py-[var(--setup-checklist-row-padding-block)] text-left hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
              >
                <span
                  aria-hidden
                  className={`flex size-5 shrink-0 items-center justify-center rounded-full border ${
                    done
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border text-transparent'
                  }`}
                >
                  <Check size={14} />
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={`block text-sm font-medium ${done ? 'text-muted-foreground line-through' : ''}`}
                  >
                    {step.label}
                  </span>
                  <span className="block text-xs leading-snug text-muted-foreground">
                    {step.hint}
                  </span>
                </span>
                <ChevronRight size={16} className="shrink-0 text-muted-foreground" />
              </button>
            </li>
          );
        })}
      </ol>
      <div className="flex justify-end">
        <Button variant="ghost" size="sm" onClick={() => update({ ...state, dismissed: true })}>
          Dismiss
        </Button>
      </div>
    </section>
  );
}
import {
  Check,
  ChevronRight,
  FolderOpen,
  Github,
  LayoutGrid,
  Lock,
  Sparkles,
} from '@/components/AnimatedIcon';
 * the server cannot observe (profile, first open). Painted surface is
 * the --setup-* theme vars (docs/plans/setup-panel-redesign.md):
 * profiles restyle it with data only.
  const steps: {
    id: string;
    label: string;
    hint: string;
    icon: typeof Lock;
    action: () => void;
  }[] = [
      icon: Lock,
      hint: 'Sync across devices.',
      icon: LayoutGrid,
      hint: 'Switch any time.',
      icon: Github,
      hint: serverItem('github')?.detail ?? 'Repos, issues and pull requests.',
      icon: Sparkles,
      hint: serverItem('chat')?.detail ?? 'Chat with any model.',
      icon: FolderOpen,
      label: 'Open something',
      hint: 'A file, chat or document.',
        className="pointer-events-auto text-sm"
  const nextId = steps.find((step) => !isDone(step.id))?.id;
  const percent = Math.round((doneCount / steps.length) * 100);
      data-setup-checklist=""
      className="pointer-events-auto w-full text-left"
      style={{
        width: 'min(100%, var(--setup-width))',
        borderRadius: 'var(--setup-radius)',
        padding: 'var(--setup-padding)',
        background: 'var(--setup-background)',
        border: '1px solid var(--setup-border)',
        boxShadow: 'var(--setup-shadow)',
      }}
      <div className="flex items-baseline justify-between pr-10">
        <h2
          className="font-semibold tracking-tight"
          style={{ fontSize: 'var(--setup-title-size)', lineHeight: 1.25 }}
        >
          Get set up
        </h2>
        <span className="text-base tabular-nums" style={{ color: 'var(--setup-hint-foreground)' }}>
          {doneCount}/{steps.length}
        className="overflow-hidden rounded-full"
        style={{
          height: 'var(--setup-progress-height)',
          marginTop: 'var(--setup-gap)',
          background: 'var(--setup-progress-background)',
        }}
          className="h-full rounded-full transition-[width] duration-(--motion-duration-base)"
          style={{ width: `${percent}%`, background: 'var(--setup-progress-fill)' }}
      <ol className="flex flex-col" style={{ marginTop: 'var(--setup-gap)', gap: '0.25rem' }}>
          const next = step.id === nextId;
          const Icon = step.icon;
                data-setup-step={step.id}
                data-setup-state={done ? 'done' : next ? 'next' : 'todo'}
                className="flex w-full min-w-0 items-center text-left transition-colors focus-visible:outline-2 focus-visible:outline-ring"
                style={{
                  gap: 'var(--setup-row-gap)',
                  borderRadius: 'var(--setup-row-radius)',
                  paddingInline: 'var(--setup-row-padding-x)',
                  paddingBlock: 'var(--setup-row-padding-y)',
                  background: next ? 'var(--setup-row-next-background)' : undefined,
                  boxShadow: next ? 'inset 0 0 0 1px var(--setup-row-next-border)' : undefined,
                }}
                onMouseEnter={(event) => {
                  if (!next)
                    event.currentTarget.style.background = 'var(--setup-row-hover-background)';
                }}
                onMouseLeave={(event) => {
                  if (!next) event.currentTarget.style.background = '';
                }}
                  className="flex shrink-0 items-center justify-center"
                  style={{
                    width: 'var(--setup-chip-size)',
                    height: 'var(--setup-chip-size)',
                    borderRadius: 'var(--setup-chip-radius)',
                    background: done
                      ? 'var(--setup-chip-done-background)'
                      : 'var(--setup-chip-background)',
                    color: done
                      ? 'var(--setup-chip-done-foreground)'
                      : 'var(--setup-chip-foreground)',
                  }}
                  {done ? <Check size={18} /> : <Icon size={18} animateOnHover />}
                    className="block truncate font-medium"
                    style={{
                      fontSize: 'var(--setup-label-size)',
                      lineHeight: 1.4,
                      color: done ? 'var(--setup-hint-foreground)' : undefined,
                    }}
                  {next ? (
                    <span
                      className="block text-pretty"
                      style={{
                        fontSize: 'var(--setup-hint-size)',
                        lineHeight: 1.5,
                        color: 'var(--setup-hint-foreground)',
                      }}
                    >
                      {step.hint}
                    </span>
                  ) : null}
                {next ? (
                  <span className="shrink-0 rounded-full bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground">
                    Next
                ) : null}
                <ChevronRight
                  size={18}
                  className="shrink-0"
                  style={{ color: 'var(--setup-hint-foreground)' }}
                />
      <div className="flex justify-end" style={{ marginTop: 'var(--setup-gap)' }}>
        <Button
          variant="ghost"
          size="sm"
          className="h-9 px-3 text-base"
          onClick={() => update({ ...state, dismissed: true })}
        >
export function SetupChecklist({ dismissible = true }: { dismissible?: boolean }) {
      label: session ? `Signed in as ${session.user.email}` : 'Create account',
      hint: 'Sync across your devices.',
      label: 'Pick a look',
      hint: 'Change it any time.',
      hint: 'Repos, issues and pull requests.',
      hint: 'Chat with any model.',
      className="pointer-events-auto w-full text-left text-card-foreground"
      <div className="flex items-baseline justify-between" style={{ gap: 'var(--setup-row-gap)' }}>
        <span
          className="shrink-0 text-sm tabular-nums"
          style={{ color: 'var(--setup-hint-foreground)' }}
          {doneCount} of {steps.length}
      <ol className="flex flex-col" style={{ marginTop: 'var(--setup-gap)', gap: '0.125rem' }}>
                    className={`block truncate ${next ? 'font-semibold' : 'font-medium'}`}
                      className="block"
                        lineHeight: 1.45,
      {dismissible ? (
        <div className="flex justify-end" style={{ marginTop: 'var(--setup-gap)' }}>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 px-2.5 text-sm"
            onClick={() => update({ ...state, dismissed: true })}
          >
            Dismiss
          </Button>
        </div>
      ) : null}
        className="flex items-baseline justify-between pr-10"
        style={{ gap: 'var(--setup-row-gap)' }}
            className="h-9 px-3 text-base"
