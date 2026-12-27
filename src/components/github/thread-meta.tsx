import { useMutation, useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import { Lock, LockOpen, Pencil, Pin, PinOff, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { useTRPC } from '@/lib/trpc';
import {
  type GitHubUserRef,
  githubErrorToast,
  relativeTime,
  selectClassName,
  UserChip,
  useInvalidateGitHub,
} from './shared';

/**
 * Issue / PR thread management (parity slice 6): labels, assignees,
 * milestone, reactions, lock/pin/draft, timeline, comment edit/delete.
 * One panel serves both thread kinds; the server shares the issues
 * endpoints for both.
 */

const REACTIONS: Array<[string, string]> = [
  ['+1', '👍'],
  ['-1', '👎'],
  ['laugh', '😄'],
  ['hooray', '🎉'],
  ['confused', '😕'],
  ['heart', '❤️'],
  ['rocket', '🚀'],
  ['eyes', '👀'],
];

interface ThreadMetaProps {
  owner: string;
  repo: string;
  number: number;
  kind: 'issue' | 'pull';
  labels: Array<{ name: string; color: string }>;
  assignees: Array<GitHubUserRef | null>;
  milestoneTitle: string | null;
  locked: boolean;
  draft?: boolean;
  merged?: boolean;
}

export function ThreadMeta(props: ThreadMetaProps) {
  const { owner, repo, number } = props;
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const labels = useQuery(trpc.integrations.githubLabels.queryOptions({ owner, repo }));
  const assignable = useQuery(
    trpc.integrations.githubAssignableUsers.queryOptions({ owner, repo }),
  );
  const milestones = useQuery(trpc.integrations.githubMilestones.queryOptions({ owner, repo }));
  const actors = useQuery(trpc.integrations.githubSuggestedActors.queryOptions({ owner, repo }));
  const prProjects = useQuery(
    trpc.integrations.githubPrProjects.queryOptions(
      { owner, repo, number },
      { enabled: props.kind === 'pull' },
    ),
  );
  const [newLabel, setNewLabel] = useState('');
  const [newLabelColor, setNewLabelColor] = useState('888888');
  const [newMilestone, setNewMilestone] = useState('');

  const done = { onSuccess: invalidate };
  const setLabels = useMutation(
    trpc.integrations.githubSetThreadLabels.mutationOptions({
      ...done,
      onError: githubErrorToast('Could not update labels'),
    }),
  );
  const createLabel = useMutation(
    trpc.integrations.githubCreateLabel.mutationOptions({
      onSuccess: () => {
        setNewLabel('');
        invalidate();
      },
      onError: githubErrorToast('Could not create label'),
    }),
  );
  const deleteLabel = useMutation(
    trpc.integrations.githubDeleteLabel.mutationOptions({
      ...done,
      onError: githubErrorToast('Could not delete label'),
    }),
  );
  const setAssignees = useMutation(
    trpc.integrations.githubSetAssignees.mutationOptions({
      ...done,
      onError: githubErrorToast('Could not update assignees'),
    }),
  );
  const assignActors = useMutation(
    trpc.integrations.githubAssignActors.mutationOptions({
      onSuccess: (_data, variables) => {
        if (variables.addActorIds.length)
          toast.add({
            title:
              props.kind === 'issue'
                ? 'Copilot assigned — a coding-agent session starts on GitHub'
                : 'Copilot assigned',
          });
        invalidate();
      },
      onError: githubErrorToast('Could not assign Copilot'),
    }),
  );
  const setProject = useMutation(
    trpc.integrations.githubPrSetProject.mutationOptions({
      ...done,
      onError: githubErrorToast('Could not update projects'),
    }),
  );
  const setMilestone = useMutation(
    trpc.integrations.githubSetThreadMilestone.mutationOptions({
      ...done,
      onError: githubErrorToast('Could not update milestone'),
    }),
  );
  const createMilestone = useMutation(
    trpc.integrations.githubCreateMilestone.mutationOptions({
      onSuccess: (milestone) => {
        setNewMilestone('');
        setMilestone.mutate({ owner, repo, number, milestoneNumber: milestone.number });
      },
      onError: githubErrorToast('Could not create milestone'),
    }),
  );
  const setLocked = useMutation(
    trpc.integrations.githubSetThreadLocked.mutationOptions({
      ...done,
      onError: githubErrorToast('Could not change lock state'),
    }),
  );
  const setPinned = useMutation(
    trpc.integrations.githubSetIssuePinned.mutationOptions({
      onSuccess: (_data, variables) => {
        toast.add({ title: variables.pinned ? 'Issue pinned' : 'Issue unpinned' });
        invalidate();
      },
      onError: githubErrorToast('Could not change pin state'),
    }),
  );
  const setDraft = useMutation(
    trpc.integrations.githubSetPullDraft.mutationOptions({
      ...done,
      onError: githubErrorToast('Could not change draft state'),
    }),
  );
  const setHeadBranch = useMutation(
    trpc.integrations.githubSetPullHeadBranch.mutationOptions({
      onSuccess: (data) => {
        toast.add({
          title: data.deleted ? `Branch ${data.branch} deleted` : `Branch ${data.branch} restored`,
        });
        invalidate();
      },
      onError: githubErrorToast('Could not change head branch'),
    }),
  );

  const activeLabels = new Set(props.labels.map((label) => label.name));
  const toggleLabel = (name: string) => {
    const next = activeLabels.has(name)
      ? [...activeLabels].filter((label) => label !== name)
      : [...activeLabels, name];
    setLabels.mutate({ owner, repo, number, labels: next });
  };
  const currentMilestone = milestones.data?.items.find(
    (milestone) => milestone.title === props.milestoneTitle,
  );
  const assignedLogins = new Set(
    props.assignees.flatMap((assignee) => (assignee ? [assignee.login] : [])),
  );

  return (
    <section className="grid gap-3 rounded-md border border-border px-3 py-2">
      <div className="grid gap-1.5">
        <h4 className="text-xs font-medium text-muted-foreground">Labels</h4>
        <span className="flex flex-wrap gap-1">
          {(labels.data?.items ?? []).map((label) => (
            <span key={label.name} className="group inline-flex items-center">
              <button
                type="button"
                aria-pressed={activeLabels.has(label.name)}
                disabled={setLabels.isPending}
                onClick={() => toggleLabel(label.name)}
                className={cn(
                  'rounded-full border px-2 py-0.5 text-[11px]',
                  activeLabels.has(label.name)
                    ? 'font-semibold text-foreground'
                    : 'text-muted-foreground opacity-70 hover:opacity-100',
                )}
                style={{
                  borderColor: `#${label.color}`,
                  backgroundColor: activeLabels.has(label.name) ? `#${label.color}33` : undefined,
                }}
              >
                {label.name}
              </button>
              <button
                type="button"
                aria-label={`Delete label ${label.name}`}
                className="hidden px-0.5 text-muted-foreground group-hover:inline"
                onClick={() => deleteLabel.mutate({ owner, repo, name: label.name })}
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
          {labels.isPending ? (
            <span className="text-xs text-muted-foreground">Loading labels…</span>
          ) : null}
        </span>
        <span className="flex flex-wrap items-center gap-1.5">
          <Input
            value={newLabel}
            onChange={(event) => setNewLabel(event.target.value)}
            placeholder="New label"
            aria-label="New label name"
            className="h-7 w-36 text-xs"
          />
          <Input
            value={newLabelColor}
            onChange={(event) => setNewLabelColor(event.target.value)}
            aria-label="New label colour (hex)"
            className="h-7 w-20 font-mono text-xs"
          />
          <Button
            size="sm"
            variant="outline"
            className="h-7"
            disabled={!newLabel.trim() || createLabel.isPending}
            onClick={() =>
              createLabel.mutate({ owner, repo, name: newLabel.trim(), color: newLabelColor })
            }
          >
            <Plus className="size-3.5" /> Label
          </Button>
        </span>
      </div>

      <div className="grid gap-1.5">
        <h4 className="text-xs font-medium text-muted-foreground">Assignees</h4>
        <span className="flex flex-wrap items-center gap-1.5 text-xs">
          {props.assignees.map((assignee) =>
            assignee ? (
              <span key={assignee.login} className="inline-flex items-center gap-1">
                <UserChip user={assignee} />
                <button
                  type="button"
                  aria-label={`Unassign ${assignee.login}`}
                  className="text-muted-foreground hover:text-foreground"
                  onClick={() =>
                    setAssignees.mutate({ owner, repo, number, remove: [assignee.login] })
                  }
                >
                  <X className="size-3" />
                </button>
              </span>
            ) : null,
          )}
          {props.assignees.length === 0 ? (
            <span className="text-muted-foreground">No one assigned</span>
          ) : null}
          <select
            aria-label="Assign user"
            className={selectClassName}
            value=""
            onChange={(event) => {
              if (event.target.value)
                setAssignees.mutate({ owner, repo, number, add: [event.target.value] });
            }}
          >
            <option value="">Assign…</option>
            {(assignable.data?.items ?? [])
              .filter((user) => user && !assignedLogins.has(user.login))
              .map((user) =>
                user ? (
                  <option key={user.login} value={user.login}>
                    {user.login}
                  </option>
                ) : null,
              )}
          </select>
          {actors.data?.copilotAvailable &&
          !props.assignees.some(
            (assignee) => assignee && assignee.login.toLowerCase().includes('copilot'),
          ) ? (
            <Button
              size="sm"
              variant="outline"
              className="h-7"
              disabled={assignActors.isPending}
              onClick={() => {
                const copilot = actors.data?.items.find((actor) => actor.copilot);
                if (copilot)
                  assignActors.mutate({
                    owner,
                    repo,
                    number,
                    kind: props.kind,
                    addActorIds: [copilot.id],
                  });
              }}
            >
              Assign Copilot
            </Button>
          ) : null}
        </span>
      </div>

      {props.kind === 'pull' ? (
        <div className="grid gap-1.5">
          <h4 className="text-xs font-medium text-muted-foreground">Projects</h4>
          <span className="flex flex-wrap items-center gap-1.5 text-xs">
            {(prProjects.data?.linked ?? []).map((project) => (
              <span key={project.id} className="inline-flex items-center gap-1">
                <Badge variant="outline">
                  {project.title} #{project.number}
                </Badge>
                <button
                  type="button"
                  aria-label={`Remove from project ${project.title}`}
                  className="text-muted-foreground hover:text-foreground"
                  disabled={setProject.isPending}
                  onClick={() =>
                    setProject.mutate({
                      owner,
                      repo,
                      number,
                      projectId: project.id,
                      itemId: project.itemId,
                      linked: false,
                    })
                  }
                >
                  <X className="size-3" />
                </button>
              </span>
            ))}
            {(prProjects.data?.linked.length ?? 0) === 0 ? (
              <span className="text-muted-foreground">No projects</span>
            ) : null}
            <select
              aria-label="Add to project"
              className={selectClassName}
              value=""
              disabled={setProject.isPending}
              onChange={(event) => {
                if (event.target.value)
                  setProject.mutate({
                    owner,
                    repo,
                    number,
                    projectId: event.target.value,
                    linked: true,
                  });
              }}
            >
              <option value="">Add to project…</option>
              {(prProjects.data?.available ?? [])
                .filter((project) => !project.linked)
                .map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.title} #{project.number}
                  </option>
                ))}
            </select>
          </span>
        </div>
      ) : null}

      <div className="grid gap-1.5">
        <h4 className="text-xs font-medium text-muted-foreground">Milestone</h4>
        <span className="flex flex-wrap items-center gap-1.5 text-xs">
          <select
            aria-label="Milestone"
            className={selectClassName}
            value={currentMilestone ? String(currentMilestone.number) : ''}
            onChange={(event) =>
              setMilestone.mutate({
                owner,
                repo,
                number,
                milestoneNumber: event.target.value ? Number(event.target.value) : null,
              })
            }
          >
            <option value="">No milestone</option>
            {(milestones.data?.items ?? []).map((milestone) => (
              <option key={milestone.number} value={milestone.number}>
                {milestone.title} ({milestone.closedIssues}/
                {milestone.openIssues + milestone.closedIssues})
              </option>
            ))}
          </select>
          {currentMilestone ? (
            <span className="text-muted-foreground">
              {currentMilestone.openIssues} open · {currentMilestone.closedIssues} closed
              {currentMilestone.dueOn
                ? ` · due ${new Date(currentMilestone.dueOn).toLocaleDateString()}`
                : ''}
            </span>
          ) : null}
          <Input
            value={newMilestone}
            onChange={(event) => setNewMilestone(event.target.value)}
            placeholder="New milestone"
            aria-label="New milestone title"
            className="h-7 w-36 text-xs"
          />
          <Button
            size="sm"
            variant="outline"
            className="h-7"
            disabled={!newMilestone.trim() || createMilestone.isPending}
            onClick={() => createMilestone.mutate({ owner, repo, title: newMilestone.trim() })}
          >
            <Plus className="size-3.5" /> Milestone
          </Button>
        </span>
      </div>

      <ReactionsBar owner={owner} repo={repo} number={number} />

      <span className="flex flex-wrap gap-1.5">
        <Button
          size="sm"
          variant="outline"
          className="h-7"
          disabled={setLocked.isPending}
          onClick={() => setLocked.mutate({ owner, repo, number, locked: !props.locked })}
        >
          {props.locked ? <LockOpen className="size-3.5" /> : <Lock className="size-3.5" />}
          {props.locked ? 'Unlock conversation' : 'Lock conversation'}
        </Button>
        {props.kind === 'issue' ? (
          <>
            <Button
              size="sm"
              variant="outline"
              className="h-7"
              disabled={setPinned.isPending}
              onClick={() => setPinned.mutate({ owner, repo, number, pinned: true })}
            >
              <Pin className="size-3.5" /> Pin issue
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7"
              disabled={setPinned.isPending}
              onClick={() => setPinned.mutate({ owner, repo, number, pinned: false })}
            >
              <PinOff className="size-3.5" /> Unpin
            </Button>
          </>
        ) : (
          <>
            <Button
              size="sm"
              variant="outline"
              className="h-7"
              disabled={setDraft.isPending || props.merged}
              onClick={() => setDraft.mutate({ owner, repo, number, draft: !props.draft })}
            >
              {props.draft ? 'Ready for review' : 'Convert to draft'}
            </Button>
            {props.merged ? (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7"
                  disabled={setHeadBranch.isPending}
                  onClick={() => setHeadBranch.mutate({ owner, repo, number, deleteBranch: true })}
                >
                  <Trash2 className="size-3.5" /> Delete head branch
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7"
                  disabled={setHeadBranch.isPending}
                  onClick={() => setHeadBranch.mutate({ owner, repo, number, deleteBranch: false })}
                >
                  Restore head branch
                </Button>
              </>
            ) : null}
          </>
        )}
      </span>

      <ThreadTimeline owner={owner} repo={repo} number={number} />
    </section>
  );
}

export function ReactionsBar({
  owner,
  repo,
  number,
  commentId,
}: {
  owner: string;
  repo: string;
  number: number;
  commentId?: number;
}) {
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const viewer = useQuery(trpc.integrations.githubViewer.queryOptions());
  const reactions = useQuery(
    trpc.integrations.githubReactions.queryOptions({ owner, repo, number, commentId }),
  );
  const setReaction = useMutation(
    trpc.integrations.githubSetReaction.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast('Could not update reaction'),
    }),
  );
  const items = reactions.data?.items ?? [];
  return (
    <span className="flex flex-wrap items-center gap-1">
      {REACTIONS.map(([content, glyph]) => {
        const matching = items.filter((reaction) => reaction.content === content);
        const mine = matching.find((reaction) => reaction.user?.login === viewer.data?.login);
        return (
          <button
            key={content}
            type="button"
            aria-pressed={Boolean(mine)}
            aria-label={`React ${content}`}
            disabled={setReaction.isPending}
            onClick={() =>
              setReaction.mutate({
                owner,
                repo,
                number,
                commentId,
                content: content as '+1',
                add: !mine,
                reactionId: mine?.id,
              })
            }
            className={cn(
              'rounded-full border px-1.5 py-0.5 text-[11px]',
              mine
                ? 'border-info/60 bg-info/10 font-semibold'
                : 'border-border text-muted-foreground hover:text-foreground',
            )}
          >
            {glyph}
            {matching.length ? ` ${matching.length}` : ''}
          </button>
        );
      })}
    </span>
  );
}

function ThreadTimeline({ owner, repo, number }: { owner: string; repo: string; number: number }) {
  const trpc = useTRPC();
  const [open, setOpen] = useState(false);
  const timeline = useQuery(
    trpc.integrations.githubThreadTimeline.queryOptions({ owner, repo, number }, { enabled: open }),
  );
  const dependencies = useQuery(
    trpc.integrations.githubIssueDependencies.queryOptions(
      { owner, repo, number },
      { enabled: open },
    ),
  );
  return (
    <div className="grid gap-1">
      <Button
        size="sm"
        variant="ghost"
        className="h-7 justify-start px-1.5"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? 'Hide timeline & dependencies' : 'Timeline & dependencies'}
      </Button>
      {open ? (
        <div className="grid gap-1 text-xs text-muted-foreground">
          {(dependencies.data?.blockedBy ?? []).map((ref) => (
            <span key={`blocked-${ref.repoFullName}-${ref.number}`}>
              Blocked by {ref.repoFullName}#{ref.number} {ref.title} ({ref.state})
            </span>
          ))}
          {(dependencies.data?.blocking ?? []).map((ref) => (
            <span key={`blocking-${ref.repoFullName}-${ref.number}`}>
              Blocking {ref.repoFullName}#{ref.number} {ref.title} ({ref.state})
            </span>
          ))}
          {(timeline.data?.items ?? [])
            .filter((event) => event.event !== 'commented')
            .map((event) => (
              <span key={event.id} className="flex flex-wrap items-center gap-1">
                <UserChip user={event.actor} />
                <span>{event.event.replaceAll('_', ' ')}</span>
                {event.label ? (
                  <Badge
                    variant="outline"
                    className="px-1.5 text-[10px]"
                    style={{ borderColor: `#${event.label.color}`, color: `#${event.label.color}` }}
                  >
                    {event.label.name}
                  </Badge>
                ) : null}
                {event.assignee ? <UserChip user={event.assignee} /> : null}
                {event.rename ? (
                  <span>
                    “{event.rename.from}” → “{event.rename.to}”
                  </span>
                ) : null}
                {event.stateReason ? <span>({event.stateReason.replaceAll('_', ' ')})</span> : null}
                {event.createdAt ? <span>{relativeTime(event.createdAt)}</span> : null}
              </span>
            ))}
          {timeline.isPending ? <span>Loading timeline…</span> : null}
        </div>
      ) : null}
    </div>
  );
}

/** Edit/delete (own comments) + reactions under one comment. */
export function CommentTools({
  owner,
  repo,
  number,
  commentId,
  body,
  authorLogin,
}: {
  owner: string;
  repo: string;
  number: number;
  commentId: number;
  body: string;
  authorLogin: string | null;
}) {
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const viewer = useQuery(trpc.integrations.githubViewer.queryOptions());
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(body);
  const update = useMutation(
    trpc.integrations.githubUpdateComment.mutationOptions({
      onSuccess: () => {
        setEditing(false);
        invalidate();
      },
      onError: githubErrorToast('Could not edit comment'),
    }),
  );
  const remove = useMutation(
    trpc.integrations.githubDeleteComment.mutationOptions({
      onSuccess: invalidate,
      onError: githubErrorToast('Could not delete comment'),
    }),
  );
  const own = viewer.data?.login != null && viewer.data.login === authorLogin;
  if (editing) {
    return (
      <div className="grid gap-1.5">
        <Textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          rows={4}
          aria-label="Edit comment"
          className="min-w-0"
        />
        <span className="flex justify-end gap-1.5">
          <Button size="sm" variant="outline" className="h-7" onClick={() => setEditing(false)}>
            Cancel
          </Button>
          <Button
            size="sm"
            className="h-7"
            disabled={!draft.trim() || update.isPending}
            onClick={() => update.mutate({ owner, repo, commentId, body: draft.trim() })}
          >
            Save comment
          </Button>
        </span>
      </div>
    );
  }
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <ReactionsBar owner={owner} repo={repo} number={number} commentId={commentId} />
      {own ? (
        <>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-1.5"
            onClick={() => {
              setDraft(body);
              setEditing(true);
            }}
          >
            <Pencil className="size-3.5" /> Edit
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-1.5"
            disabled={remove.isPending}
            onClick={() => remove.mutate({ owner, repo, commentId })}
          >
            <Trash2 className="size-3.5" /> Delete
          </Button>
        </>
      ) : null}
    </span>
  );
}

/** Edit title/body for an issue or PR, with close reasons for issues. */
export function EditThread({
  owner,
  repo,
  number,
  kind,
  title,
  body,
  state,
}: {
  owner: string;
  repo: string;
  number: number;
  kind: 'issue' | 'pull';
  title: string;
  body: string;
  state: string;
}) {
  const trpc = useTRPC();
  const invalidate = useInvalidateGitHub();
  const [open, setOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState(title);
  const [draftBody, setDraftBody] = useState(body);
  const onSuccess = () => {
    setOpen(false);
    invalidate();
  };
  const updateIssue = useMutation(
    trpc.integrations.githubUpdateIssue.mutationOptions({
      onSuccess,
      onError: githubErrorToast('Could not update issue'),
    }),
  );
  const updatePull = useMutation(
    trpc.integrations.githubUpdatePullRequest.mutationOptions({
      onSuccess,
      onError: githubErrorToast('Could not update pull request'),
    }),
  );
  if (!open) {
    return (
      <span className="flex flex-wrap gap-1.5">
        <Button
          size="sm"
          variant="outline"
          className="h-7"
          onClick={() => {
            setDraftTitle(title);
            setDraftBody(body);
            setOpen(true);
          }}
        >
          <Pencil className="size-3.5" /> Edit {kind === 'issue' ? 'issue' : 'pull request'}
        </Button>
        {kind === 'issue' && state === 'open' ? (
          <>
            <Button
              size="sm"
              variant="outline"
              className="h-7"
              disabled={updateIssue.isPending}
              onClick={() =>
                updateIssue.mutate({
                  owner,
                  repo,
                  number,
                  state: 'closed',
                  stateReason: 'completed',
                })
              }
            >
              Close as completed
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7"
              disabled={updateIssue.isPending}
              onClick={() =>
                updateIssue.mutate({
                  owner,
                  repo,
                  number,
                  state: 'closed',
                  stateReason: 'not_planned',
                })
              }
            >
              Close as not planned
            </Button>
          </>
        ) : null}
        {kind === 'issue' && state === 'closed' ? (
          <Button
            size="sm"
            variant="outline"
            className="h-7"
            disabled={updateIssue.isPending}
            onClick={() =>
              updateIssue.mutate({ owner, repo, number, state: 'open', stateReason: 'reopened' })
            }
          >
            Reopen issue
          </Button>
        ) : null}
        {kind === 'pull' && state === 'closed' ? (
          <Button
            size="sm"
            variant="outline"
            className="h-7"
            disabled={updatePull.isPending}
            onClick={() => updatePull.mutate({ owner, repo, number, state: 'open' })}
          >
            Reopen pull request
          </Button>
        ) : null}
      </span>
    );
  }
  return (
    <div className="grid gap-1.5 rounded-md border border-border px-3 py-2">
      <Input
        value={draftTitle}
        onChange={(event) => setDraftTitle(event.target.value)}
        aria-label="Title"
        className="h-8"
      />
      <Textarea
        value={draftBody}
        onChange={(event) => setDraftBody(event.target.value)}
        rows={6}
        aria-label="Body"
        className="min-w-0"
      />
      <span className="flex justify-end gap-1.5">
        <Button size="sm" variant="outline" className="h-7" onClick={() => setOpen(false)}>
          Cancel
        </Button>
        <Button
          size="sm"
          className="h-7"
          disabled={!draftTitle.trim() || updateIssue.isPending || updatePull.isPending}
          onClick={() =>
            kind === 'issue'
              ? updateIssue.mutate({
                  owner,
                  repo,
                  number,
                  title: draftTitle.trim(),
                  body: draftBody,
                })
              : updatePull.mutate({
                  owner,
                  repo,
                  number,
                  title: draftTitle.trim(),
                  body: draftBody,
                })
          }
        >
          Save
        </Button>
      </span>
    </div>
  );
}
