import { STORAGE_KEY } from '@dockflow/lib/panel-ux/query-history-storage';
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
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { useSession } from '@/lib/auth-client';
import { openPanel } from '@/lib/layout';
import { requestSettingsTab } from '@/lib/palette/settings-tab-request';
import { useAppStore } from '@/store/app-store';
import { type ChecklistState, SETUP_CHECKLIST_CHANGED_EVENT } from './SetupChecklist';
import { loadState } from './SetupChecklist-load-state';
import { useSetupStatus } from './use-setup-status';

function saveState(state: ChecklistState) {
  try {
    writeScopedMirror(STORAGE_KEY, JSON.stringify(state));
    window.dispatchEvent(new Event(SETUP_CHECKLIST_CHANGED_EVENT));
  } catch {
    // Storage full/blocked: checklist still works for the session.
  }
}

export function SetupChecklist({
  embedded = false,
  dismissible = true,
}: {
  embedded?: boolean;
  dismissible?: boolean;
} = {}) {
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

  const steps: {
    id: string;
    label: string;
    hint: string;
    icon: typeof Lock;
    action: () => void;
  }[] = [
    {
      id: 'account',
      icon: Lock,
      label: session?.user?.email ? `Signed in as ${session.user.email}` : 'Create your account',
      hint: 'Syncs your workspace, settings and keychain across devices.',
      action: () => {
        if (!session) setAuthDialogOpen(true);
      },
    },
    {
      id: 'profile',
      icon: LayoutGrid,
      label: 'Pick a profile and theme',
      hint: 'Dockflow, VS Code, Claude, ChatGPT, macOS or Windows — switch any time.',
      action: () => {
        requestSettingsTab('profiles');
        openPanel('settings');
      },
    },
    {
      id: 'github',
      icon: Github,
      label: 'Connect GitHub',
      hint:
        serverItem('github')?.detail ??
        'Browse repos, issues and pull requests without leaving Dockflow.',
      action: () => openPanel('github'),
    },
    {
      id: 'ai',
      icon: Sparkles,
      label: 'Add an AI provider',
      hint: serverItem('agent')?.detail ?? 'Agent with any model through the built-in gateway.',
      action: () => openPanel('agent'),
    },
    {
      id: 'first',
      icon: FolderOpen,
      label: 'Open your first file, agent or document',
      hint: 'Everything lives in tabs you can split, float and rearrange.',
      action: () => openPanel('files'),
    },
  ];
  const isDone = (id: string) =>
    state.done.includes(id) ||
    (id === 'account' && !!session) ||
    (id === 'github' && serverItem('github')?.state === 'ok') ||
    (id === 'ai' && serverItem('agent')?.state === 'ok');
  const doneCount = steps.filter((step) => isDone(step.id)).length;

  if (state.dismissed && dismissible) {
    return (
      <Button
        variant="ghost"
        size="sm"
        className="pointer-events-auto text-sm text-muted-foreground"
        onClick={() => update({ ...state, dismissed: false })}
      >
        Setup checklist ({doneCount}/{steps.length})
      </Button>
    );
  }

  const nextId = steps.find((step) => !isDone(step.id))?.id;
  const percent = Math.round((doneCount / steps.length) * 100);

  return (
    <section
      aria-label="Setup checklist"
      data-setup-checklist=""
      className="pointer-events-auto w-full text-start"
      style={{
        width: 'min(100%, var(--setup-width, var(--setup-checklist-max-width)))',
        borderRadius: 'var(--setup-radius)',
        padding: 'var(--setup-padding)',
        background: 'var(--setup-background)',
        border: '1px solid var(--setup-border)',
        boxShadow: 'var(--setup-shadow)',
      }}
    >
      <div
        className="flex items-baseline justify-between pe-10"
        style={{ gap: 'var(--setup-row-gap)' }}
      >
        {embedded ? (
          <span />
        ) : (
          <h2
            className="font-semibold tracking-tight"
            style={{ fontSize: 'var(--setup-title-size)', lineHeight: 1.25 }}
          >
            Get set up
          </h2>
        )}
        <span
          className="shrink-0 text-base tabular-nums"
          style={{ color: 'var(--setup-hint-foreground)' }}
        >
          {doneCount} of {steps.length} done
        </span>
      </div>
      <div
        className="overflow-hidden rounded-full"
        style={{
          height: 'var(--setup-progress-height)',
          marginTop: 'var(--setup-gap)',
          background: 'var(--setup-progress-background)',
        }}
        role="progressbar"
        aria-valuenow={doneCount}
        aria-valuemin={0}
        aria-valuemax={steps.length}
        aria-label="Setup progress"
      >
        <div
          className="h-full rounded-full transition-[width] duration-(--motion-duration-base)"
          style={{ width: `${percent}%`, background: 'var(--setup-progress-fill)' }}
        />
      </div>
      <ol
        className="flex flex-col"
        style={{ marginTop: 'var(--setup-gap)', gap: 'var(--setup-checklist-gap)' }}
      >
        {steps.map((step) => {
          const done = isDone(step.id);
          const next = step.id === nextId;
          const Icon = step.icon;
          return (
            <li key={step.id}>
              <Button
                variant="row"
                size="sm"
                type="button"
                data-setup-step={step.id}
                data-setup-state={done ? 'done' : next ? 'next' : 'todo'}
                onClick={() => visit(step.id, step.action)}
                className="flex w-full min-w-0 items-center text-start transition-colors focus-visible:outline-(length:--ring-width) focus-visible:outline-ring"
                style={{
                  gap: 'var(--setup-row-gap)',
                  borderRadius: 'var(--setup-row-radius)',
                  paddingInline: 'var(--setup-row-padding-x)',
                  paddingBlock:
                    'var(--setup-row-padding-y, var(--setup-checklist-row-padding-block))',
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
              >
                <span
                  aria-hidden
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
                >
                  {done ? <Check className="size-5" /> : <Icon className="size-5" animateOnHover />}
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={`block truncate ${next ? 'font-semibold' : 'font-medium'} ${done ? 'line-through' : ''}`}
                    style={{
                      fontSize: 'var(--setup-label-size)',
                      lineHeight: 1.4,
                      color: done ? 'var(--setup-hint-foreground)' : undefined,
                    }}
                  >
                    {step.label}
                  </span>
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
                </span>
                {next ? (
                  <span className="shrink-0 rounded-full bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground">
                    Next
                  </span>
                ) : null}
                <ChevronRight
                  className="size-5 shrink-0"
                  style={{ color: 'var(--setup-hint-foreground)' }}
                />
              </Button>
            </li>
          );
        })}
      </ol>
      {dismissible ? (
        <div className="flex justify-end" style={{ marginTop: 'var(--setup-gap)' }}>
          <Button
            variant="ghost"
            size="sm"
            className="h-9 px-3 text-base"
            onClick={() => update({ ...state, dismissed: true })}
          >
            Dismiss
          </Button>
        </div>
      ) : null}
    </section>
  );
}
