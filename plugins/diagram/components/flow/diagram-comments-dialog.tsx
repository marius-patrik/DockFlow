import { Badge } from '@dockflow/lib/components/ui/badge';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@dockflow/lib/components/ui/dialog';
import { Label } from '@dockflow/lib/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@dockflow/lib/components/ui/select';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import type { DiagramComment } from '@dockflow/plugin-diagram/functions/diagram-model';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

const WHOLE_DIAGRAM = '__whole-diagram__';

export interface DiagramCommentsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  comments: DiagramComment[];
  nodes: Array<{ id: string; label: string }>;
  /** `diagram.showResolvedComments` setting. */
  showResolvedDefault: boolean;
  onAdd: (text: string, nodeId: string | null) => void;
  onToggleResolved: (comment: DiagramComment) => void;
  onDelete: (commentId: string) => void;
}

/** Diagram comments: add (whole diagram or one node), resolve, delete.
 * Comments persist inside the diagram code, so they sync with it. */
export function DiagramCommentsDialog({
  open,
  onOpenChange,
  comments,
  nodes,
  showResolvedDefault,
  onAdd,
  onToggleResolved,
  onDelete,
}: DiagramCommentsDialogProps) {
  const { t, i18n } = useTranslation();
  const [draft, setDraft] = useState('');
  const [nodeId, setNodeId] = useState(WHOLE_DIAGRAM);
  const [error, setError] = useState<string | null>(null);
  const [showResolved, setShowResolved] = useState(showResolvedDefault);
  const draftRef = useRef<HTMLTextAreaElement | null>(null);
  useEffect(() => {
    if (open) setShowResolved(showResolvedDefault);
  }, [open, showResolvedDefault]);
  const visible = comments.filter((comment) => showResolved || !comment.resolved);
  const nodeLabel = (id: string | null) =>
    id === null
      ? t('diagramPanel.wholeDiagram')
      : (nodes.find((node) => node.id === id)?.label.split('\n')[0] ?? id);
  const submit = () => {
    if (!draft.trim()) {
      setError(t('diagramPanel.commentRequired'));
      draftRef.current?.focus();
      return;
    }
    onAdd(draft.trim(), nodeId === WHOLE_DIAGRAM ? null : nodeId);
    setDraft('');
    setError(null);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {t('diagramPanel.comments')} ({comments.length})
          </DialogTitle>
        </DialogHeader>
        <div className="flex items-center gap-2 text-sm">
          <Checkbox
            id="diagram-comments-show-resolved"
            checked={showResolved}
            onCheckedChange={(checked) => setShowResolved(checked === true)}
          />
          <Label htmlFor="diagram-comments-show-resolved">{t('diagramPanel.showResolved')}</Label>
        </div>
        {visible.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('diagramPanel.noComments')}</p>
        ) : (
          <ul className="grid gap-2">
            {visible.map((comment) => (
              <li key={comment.id} className="grid gap-1 rounded-md border border-border p-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">{comment.author}</span>
                  <span>{nodeLabel(comment.nodeId)}</span>
                  {comment.createdAt ? (
                    <span>
                      {new Intl.DateTimeFormat(i18n.language, {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      }).format(new Date(comment.createdAt))}
                    </span>
                  ) : null}
                  {comment.resolved ? (
                    <Badge variant="secondary">{t('diagramPanel.resolved')}</Badge>
                  ) : null}
                </div>
                <p className="whitespace-pre-wrap text-sm">{comment.text}</p>
                <div className="flex gap-1.5">
                  <Button size="sm" variant="outline" onClick={() => onToggleResolved(comment)}>
                    {comment.resolved ? t('diagramPanel.reopen') : t('diagramPanel.resolve')}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => onDelete(comment.id)}>
                    {t('diagramPanel.deleteComment')}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <div className="grid gap-1.5">
          <Label htmlFor="diagram-comment-node">{t('diagramPanel.commentOn')}</Label>
          <Select value={nodeId} onValueChange={(value) => value && setNodeId(value)}>
            <SelectTrigger id="diagram-comment-node" aria-label={t('diagramPanel.commentOn')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={WHOLE_DIAGRAM}>{t('diagramPanel.wholeDiagram')}</SelectItem>
              {nodes.map((node) => (
                <SelectItem key={node.id} value={node.id}>
                  {node.label.split('\n')[0]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Textarea
            ref={draftRef}
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
              if (event.target.value.trim()) setError(null);
            }}
            placeholder={t('diagramPanel.commentPlaceholder')}
            aria-label={t('diagramPanel.addComment')}
            aria-invalid={error !== null || undefined}
            aria-describedby={error ? 'diagram-comment-error' : undefined}
          />
          {error ? (
            <p id="diagram-comment-error" className="text-xs text-destructive">
              {error}
            </p>
          ) : null}
          <div>
            <Button onClick={submit}>{t('diagramPanel.addComment')}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
