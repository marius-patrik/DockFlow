import { Button } from '@dockflow/lib/components/ui/button';
import { toast } from '@dockflow/lib/components/ui/toast';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { fetchAllPresentationPages } from '@/lib/fetch-all-presentation-pages';
import { inspectSlideDeck, slideDeckInfo, sortRecentPresentations } from '@/lib/slide-file';
import type { SlideDeck } from '@/lib/slide-model';
import { useTRPC, useTRPCClient } from '@/lib/trpc';
import { useTRPC } from '@/lib/trpc';
import { inspectSlideDeck, slideDeckInfo } from '../../functions/slide-file';
import type { SlideDeck } from '../../functions/slide-model';
import { getSlideHost } from '../slide-host/get-slide-host';

const inputClass = 'w-full rounded-md border bg-transparent px-2 py-1 text-sm';
const buttonClass =
  'inline-flex h-7 w-full items-center justify-start gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 text-start text-xs font-medium whitespace-normal transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50';

function download(filename: string, dataBase64: string) {
  const bytes = Uint8Array.from(atob(dataBase64), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes]));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export interface SlideFileSectionProps {
  deck: SlideDeck;
  deckId: number | null;
  onDeck: (patch: Partial<SlideDeck>) => void;
  onReplaceDeck: (deck: SlideDeck) => void;
  onOpen: (id: number) => void;
  onSavedCopy: (id: number, updatedAt: string) => void;
}

/** §1 File/Backstage surface: Info, properties, Save As, mark final,
 * Document Inspector, Recent presentations. */
export function SlideFileSection(props: SlideFileSectionProps) {
  const { deck, deckId } = props;
  const { t } = useTranslation();
  const trpc = useTRPC();
  const client = useTRPCClient();
  const trpc = getSlideHost().useSlideApi();
  const queryClient = useQueryClient();
  const [saveAsName, setSaveAsName] = useState('');
  const [saveAsFormat, setSaveAsFormat] = useState<'dockflow' | 'pptx' | 'pdf'>('dockflow');
  const [showInspector, setShowInspector] = useState(false);
  const info = slideDeckInfo(deck);
  const findings = inspectSlideDeck(deck);
  const list = useQuery({
    queryKey: trpc.presentations.list.queryKey(),
    queryFn: async () =>
      sortRecentPresentations(
        await fetchAllPresentationPages((cursor) =>
          client.presentations.list.query({ limit: 50, ...(cursor ? { cursor } : {}) }),
        ),
      ),
  });
  const saveAs = useMutation(trpc.presentations.saveAs.mutationOptions());
  const clean = useMutation(trpc.presentations.clean.mutationOptions());
  const setPinned = useMutation(trpc.presentations.setPinned.mutationOptions());
  const clearRecent = useMutation(trpc.presentations.clearRecent.mutationOptions());
  const deleteDeck = useMutation(trpc.presentations.delete.mutationOptions());
  const invalidateList = () =>
    void queryClient.invalidateQueries({ queryKey: trpc.presentations.list.queryKey() });

  const property = (key: keyof SlideDeck['properties'], label: string) => (
    <label key={key} className="flex flex-col gap-1">
      <span className="text-xs text-muted-foreground">{label}</span>
      <input
        className={inputClass}
        value={deck.properties[key]}
        disabled={deck.final}
        onChange={(e) =>
          props.onDeck({ properties: { ...deck.properties, [key]: e.target.value } })
        }
      />
    </label>
  );

  return (
    <section className="flex flex-col gap-2 border-t pt-3">
      <h3 className="font-medium">{t('slide.file', { defaultValue: 'File' })}</h3>
      {deck.final && (
        <p className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-xs">
          {t('slide.markedFinal', {
            defaultValue: 'Marked as final — read-only. Unmark to edit.',
          })}
        </p>
      )}
      <dl className="grid grid-cols-2 gap-x-2 text-xs text-muted-foreground">
        <dt>Slides</dt>
        <dd>
          {info.slideCount} ({info.hiddenSlides} hidden)
        </dd>
        <dt>Shapes / words</dt>
        <dd>
          {info.shapeCount} / {info.wordCount}
        </dd>
        <dt>Size</dt>
        <dd>{Math.max(1, Math.round(info.sizeBytes / 1024))} KB</dd>
        <dt>Notes / tables / charts / images</dt>
        <dd>
          {info.notesSlides} / {info.tables} / {info.charts} / {info.images}
        </dd>
      </dl>
      {property('author', 'Author')}
      {property('subject', 'Subject')}
      {property('keywords', 'Keywords')}
      {property('category', 'Category')}
      {property('status', 'Status')}
      {property('company', 'Company')}
      {property('comments', 'Comments')}
      <Button
        variant="outline"
        size="sm"
        type="button"
        className={buttonClass}
        onClick={() => props.onDeck({ final: !deck.final })}
      >
        {deck.final ? 'Unmark as final' : 'Mark as final'}
      </Button>
      <div className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">Save As</span>
        <input
          className={inputClass}
          placeholder={deck.title}
          value={saveAsName}
          onChange={(e) => setSaveAsName(e.target.value)}
          aria-label="Save As name"
        />
        <select
          className={inputClass}
          value={saveAsFormat}
          onChange={(e) => setSaveAsFormat(e.target.value as typeof saveAsFormat)}
          aria-label="Save As format"
        >
          <option value="dockflow">Dockflow presentation</option>
          <option value="pptx">PowerPoint (.pptx)</option>
          <option value="pdf">PDF</option>
        </select>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          disabled={saveAs.isPending}
          onClick={async () => {
            const result = await saveAs.mutateAsync({
              deck,
              name: saveAsName.trim() || deck.title,
              format: saveAsFormat,
            });
            if (result.dataBase64) download(result.filename, result.dataBase64);
            if (result.presentation) {
              props.onSavedCopy(result.presentation.id, result.presentation.updatedAt);
              invalidateList();
            }
            toast.add({ title: `Saved as ${result.filename}` });
          }}
        >
          Save As
        </Button>
      </div>
      <Button
        variant="outline"
        size="sm"
        type="button"
        className={buttonClass}
        onClick={() => setShowInspector((v) => !v)}
      >
        Inspect Document
      </Button>
      {showInspector &&
        findings.map((finding) => (
          <div key={finding.kind} className="flex items-center justify-between gap-2 text-xs">
            <span>
              {finding.label}: {finding.count}
            </span>
            {finding.removable && finding.count > 0 && !deck.final && (
              <Button
                variant="plain"
                size="none"
                type="button"
                className="rounded border px-1.5 py-0.5"
                onClick={async () => {
                  const result = await clean.mutateAsync({ deck, kind: finding.kind });
                  props.onReplaceDeck(result.deck as SlideDeck);
                }}
              >
                Remove all
              </Button>
            )}
          </div>
        ))}
      <div className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">Recent presentations</span>
        {(list.data ?? []).slice(0, 12).map((row) => (
          <div key={row.id} className="flex items-center gap-1 text-xs">
            <Button
              variant="plain"
              size="none"
              type="button"
              className="min-w-0 flex-1 truncate rounded border px-1.5 py-1 text-start"
              onClick={() => props.onOpen(row.id)}
            >
              {row.pinned ? '📌 ' : ''}
              {row.name} · {row.slideCount} slides
              {row.final ? ' · final' : ''}
            </Button>
            <Button
              variant="plain"
              size="none"
              type="button"
              className="rounded border px-1.5 py-1"
              aria-label={row.pinned ? `Unpin ${row.name}` : `Pin ${row.name}`}
              onClick={async () => {
                await setPinned.mutateAsync({ id: row.id, pinned: !row.pinned });
                if (row.id === deckId) props.onDeck({ pinned: !row.pinned });
                invalidateList();
              }}
            >
              {row.pinned ? 'Unpin' : 'Pin'}
            </Button>
            <Button
              variant="plain"
              size="none"
              type="button"
              className="rounded border px-1.5 py-1"
              aria-label={`Remove ${row.name}`}
              onClick={async () => {
                await deleteDeck.mutateAsync({ id: row.id });
                invalidateList();
              }}
            >
              Remove
            </Button>
          </div>
        ))}
        <Button
          variant="outline"
          size="sm"
          type="button"
          className={buttonClass}
          onClick={async () => {
            const result = await clearRecent.mutateAsync();
            invalidateList();
            toast.add({
              title: `Removed ${result.removed} recent presentations (${result.keptPinned} pinned kept)`,
            });
          }}
        >
          Clear unpinned recents
        </Button>
      </div>
    </section>
  );
}
