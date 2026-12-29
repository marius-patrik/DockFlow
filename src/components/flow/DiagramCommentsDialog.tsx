import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import type { DiagramComment, DiagramCommentChange, VisualModel } from '@/lib/diagram-model';

const WHOLE_DIAGRAM = '__whole__';

/** Diagram comments: whole-diagram or node-anchored, resolve/reopen,
 * delete. They persist inside the diagram code's visual metadata, so
 * they save locally and to the account with the diagram itself. */
export function DiagramCommentsDialog({
  open,
  onOpenChange,
  model,
  onChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  model: VisualModel | null;
  onChange: (change: DiagramCommentChange) => void;
}) {
  const { t, i18n } = useTranslation();
  const [draft, setDraft] = useState('');
  const [anchor, setAnchor] = useState(WHOLE_DIAGRAM);
  const [submitted, setSubmitted] = useState(false);
  const comments: DiagramComment[] = model?.comments ?? [];
  const nodeLabel = (nodeId: string | undefined) =>
    model?.nodes.find((node) => node.id === nodeId)?.label;
  const submit = () => {
    setSubmitted(true);
    if (!draft.trim()) return;
    onChange({
      kind: 'add',
      comment: {
        id: `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
        text: draft,
        nodeId: anchor === WHOLE_DIAGRAM ? undefined : anchor,
        createdAt: new Date().toISOString(),
      },
    });
    setDraft('');
    setSubmitted(false);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('diagramUx.comments')}</DialogTitle>
          <DialogDescription>{t('diagramUx.commentsHint')}</DialogDescription>
        </DialogHeader>
        {comments.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('diagramUx.noComments')}</p>
        ) : (
          <ul className="grid gap-2">
            {comments.map((comment) => {
              const label = nodeLabel(comment.nodeId);
              return (
                <li
                  key={comment.id}
                  className="grid gap-1 rounded-(--button-radius) border border-border p-3"
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span>
                      {label ? t('diagramUx.anchoredTo', { label }) : t('diagramUx.wholeDiagram')}
                    </span>
                    <span>
                      {new Date(comment.createdAt).toLocaleString(i18n.language, {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </span>
                    {comment.resolved ? (
                      <Badge variant="secondary">{t('diagramUx.resolved')}</Badge>
                    ) : null}
                  </div>
                  <p
                    className={
                      comment.resolved
                        ? 'text-sm whitespace-pre-wrap text-muted-foreground line-through'
                        : 'text-sm whitespace-pre-wrap'
                    }
                  >
                    {comment.text}
                  </p>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        onChange({
                          kind: 'set-resolved',
                          id: comment.id,
                          resolved: !comment.resolved,
                        })
                      }
                    >
                      {comment.resolved ? t('diagramUx.reopen') : t('diagramUx.resolve')}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => onChange({ kind: 'delete', id: comment.id })}
                    >
                      {t('diagramUx.deleteComment')}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <div className="grid gap-2">
          <Label htmlFor="diagram-comment-text">{t('diagramUx.commentLabel')}</Label>
          <Textarea
            id="diagram-comment-text"
            value={draft}
            placeholder={t('diagramUx.commentPlaceholder')}
            aria-invalid={(submitted && !draft.trim()) || undefined}
            aria-describedby={submitted && !draft.trim() ? 'diagram-comment-error' : undefined}
            onChange={(event) => setDraft(event.target.value)}
          />
          {submitted && !draft.trim() ? (
            <p id="diagram-comment-error" className="text-xs text-destructive">
              {t('diagramUx.commentRequired')}
            </p>
          ) : null}
          <Label htmlFor="diagram-comment-anchor">{t('diagramUx.anchorLabel')}</Label>
          <Select
            value={anchor}
            items={{
              [WHOLE_DIAGRAM]: t('diagramUx.wholeDiagram'),
              ...Object.fromEntries(
                (model?.nodes ?? [])
                  .filter((node) => node.shape !== 'group')
                  .map((node) => [node.id, node.label]),
              ),
            }}
            onValueChange={(value) => setAnchor(value ?? WHOLE_DIAGRAM)}
          >
            <SelectTrigger id="diagram-comment-anchor" aria-label={t('diagramUx.anchorLabel')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={WHOLE_DIAGRAM}>{t('diagramUx.wholeDiagram')}</SelectItem>
              {(model?.nodes ?? [])
                .filter((node) => node.shape !== 'group')
                .map((node) => (
                  <SelectItem key={node.id} value={node.id}>
                    {node.label}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t('diagramUx.close')}
          </Button>
          <Button onClick={submit}>{t('diagramUx.addComment')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
