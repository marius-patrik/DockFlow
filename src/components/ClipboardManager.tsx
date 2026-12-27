import {
  ClipboardList,
  FileText,
  Image as ImageIcon,
  Pin,
  PinOff,
  Search,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Copy } from '@/components/AnimatedIcon';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import {
  type ClipboardHistoryItem,
  clearClipboardHistory,
  closeClipboardManager,
  copyHistoryItem,
  getLastEditable,
  insertIntoEditable,
  mergeServerClipboard,
  openClipboardManager,
  removeClipboardItem,
  setClipboardPinned,
  setClipboardSyncHandler,
  useClipboardHistory,
  useClipboardManagerOpen,
} from '@/lib/clipboard';
import { bindingLabel, useKeybindingsVersion } from '@/lib/keybindings';
import { useSetting } from '@/lib/settings';
import { useTRPCClient } from '@/lib/trpc';
import { cn } from '@/lib/utils';

/**
 * Clipboard manager: history browser (search / pin / delete / clear /
 * re-copy / paste-back into the last focused editable) plus the account
 * sync wiring. Opened via the shell element, Cmd+Shift+V, the command
 * palette, or the context menu.
 */

export function ClipboardSync() {
  const client = useTRPCClient();
  const { data: session } = useSession();
  const userId = session?.user.id ?? null;
  const loadedFor = useRef<string | null>(null);

  useEffect(() => {
    if (!userId) {
      setClipboardSyncHandler(null);
      loadedFor.current = null;
      return;
    }
    setClipboardSyncHandler({
      add: async (item) => {
        const row = await client.clipboard.add.mutate({
          kind: item.kind,
          text: item.text,
          html: item.html,
          imageDataUrl: item.imageDataUrl,
          preview: item.preview,
          source: item.source,
          pinned: item.pinned,
          hash: item.hash,
        });
        return row.id;
      },
      remove: async (serverId) => {
        await client.clipboard.remove.mutate({ id: serverId });
      },
      setPinned: async (serverId, pinned) => {
        await client.clipboard.setPinned.mutate({ id: serverId, pinned });
      },
      clear: async (keepPinned) => {
        await client.clipboard.clear.mutate({ keepPinned });
      },
      prune: async (limit) => {
        await client.clipboard.prune.mutate({ limit });
      },
    });
    if (loadedFor.current !== userId) {
      loadedFor.current = userId;
      client.clipboard.list
        .query({ limit: 500 })
        .then((rows) => {
          mergeServerClipboard(
            rows.map((row) => ({
              localId: `clip-server-${row.id}`,
              serverId: row.id,
              kind: row.kind,
              text: row.text,
              html: row.html,
              imageDataUrl: row.imageDataUrl,
              preview: row.preview,
              source: row.source,
              pinned: row.pinned,
              hash: row.hash,
              createdAt: row.createdAt,
              updatedAt: row.updatedAt,
            })),
          );
        })
        .catch(() => {
          // Table not pushed yet / offline: local history still works.
          loadedFor.current = null;
        });
    }
    return () => setClipboardSyncHandler(null);
  }, [userId, client]);

  return null;
}

function kindIcon(item: ClipboardHistoryItem) {
  if (item.kind === 'image') return <ImageIcon className="size-4 shrink-0" />;
  if (item.kind === 'files') return <FileText className="size-4 shrink-0" />;
  return <ClipboardList className="size-4 shrink-0" />;
}

function timeLabel(iso: string): string {
  const date = new Date(iso);
  const today = new Date();
  const sameDay = date.toDateString() === today.toDateString();
  return sameDay
    ? date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function ClipboardManagerDialog() {
  const open = useClipboardManagerOpen();
  const history = useClipboardHistory();
  const [query, setQuery] = useState('');
  useKeybindingsVersion();

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return history;
    return history.filter(
      (item) =>
        item.preview.toLowerCase().includes(needle) ||
        (item.text ?? '').toLowerCase().includes(needle) ||
        (item.source ?? '').toLowerCase().includes(needle),
    );
  }, [history, query]);

  const pasteBack = async (item: ClipboardHistoryItem) => {
    const ok = await copyHistoryItem(item);
    if (!ok) return;
    const editable = getLastEditable();
    closeClipboardManager();
    if (editable && item.kind !== 'image' && item.kind !== 'files') {
      // Let the dialog unmount/focus settle before inserting.
      requestAnimationFrame(() => {
        insertIntoEditable(editable, {
          text: item.text ?? '',
          html: item.html ?? undefined,
        });
      });
      toast.add({ title: 'Pasted from clipboard history' });
    } else {
      toast.add({ title: 'Copied to clipboard' });
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          closeClipboardManager();
          setQuery('');
        }
      }}
    >
      <DialogContent className="min-w-0 sm:max-w-lg">
        <DialogHeader className="min-w-0">
          <DialogTitle>Clipboard history</DialogTitle>
          <DialogDescription>
            Click an item to copy it
            {bindingLabel('edit.clipboard-history')
              ? ` · ${bindingLabel('edit.clipboard-history')}`
              : ''}
            . Pinned items survive clearing.
          </DialogDescription>
        </DialogHeader>
        <div className="relative min-w-0">
          <Search className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search clipboard…"
            className="h-8 pl-7"
            autoFocus
          />
        </div>
        <ScrollArea className="max-h-[50vh] min-w-0">
          <div className="flex min-w-0 flex-col gap-1 pr-2">
            {filtered.length === 0 ? (
              <p className="p-3 text-sm text-muted-foreground">
                {history.length === 0
                  ? 'Nothing copied yet. Copy something and it will show up here.'
                  : 'No clipboard items match your search.'}
              </p>
            ) : (
              filtered.map((item) => (
                <div
                  key={item.localId}
                  className={cn(
                    'group flex min-w-0 items-start gap-2 rounded-md border border-transparent px-2 py-1.5 hover:border-border hover:bg-accent/50',
                    item.pinned && 'border-border bg-accent/30',
                  )}
                >
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 items-start gap-2 text-left"
                    onClick={() => void pasteBack(item)}
                  >
                    <span className="mt-0.5 text-muted-foreground">{kindIcon(item)}</span>
                    {item.kind === 'image' && item.imageDataUrl ? (
                      <img
                        src={item.imageDataUrl}
                        alt=""
                        className="h-10 w-14 shrink-0 rounded object-cover"
                      />
                    ) : null}
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 block text-sm break-words">
                        {item.preview || item.text || '(empty)'}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {timeLabel(item.updatedAt)}
                        {item.source ? ` · ${item.source}` : ''}
                        {item.kind === 'html' ? ' · rich text' : ''}
                      </span>
                    </span>
                  </button>
                  <span className="flex shrink-0 gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                    <Tip content={item.pinned ? 'Unpin' : 'Pin'}>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label={item.pinned ? 'Unpin clipboard item' : 'Pin clipboard item'}
                        onClick={() => setClipboardPinned(item.localId, !item.pinned)}
                      >
                        {item.pinned ? <PinOff /> : <Pin />}
                      </Button>
                    </Tip>
                    <Tip content="Copy">
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label="Copy clipboard item"
                        onClick={() => void copyHistoryItem(item)}
                      >
                        <Copy />
                      </Button>
                    </Tip>
                    <Tip content="Delete">
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label="Delete clipboard item"
                        onClick={() => removeClipboardItem(item.localId)}
                      >
                        <Trash2 />
                      </Button>
                    </Tip>
                  </span>
                </div>
              ))
            )}
          </div>
        </ScrollArea>
        <DialogFooter className="flex-wrap">
          <Button
            variant="ghost"
            disabled={history.length === 0}
            onClick={() => clearClipboardHistory(true)}
          >
            Clear (keep pinned)
          </Button>
          <Button variant="outline" onClick={closeClipboardManager}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Shell element button opening the manager. */
export function ClipboardButton({ compact = false }: { compact?: boolean }) {
  useKeybindingsVersion();
  const persist = useSetting<boolean>('clipboard.persist');
  void persist;
  return (
    <Tip content="Clipboard history" shortcut={bindingLabel('edit.clipboard-history') || undefined}>
      <Button
        variant="ghost"
        size={compact ? 'icon-sm' : 'sm'}
        aria-label="Clipboard history"
        onClick={openClipboardManager}
      >
        <ClipboardList className="size-4" />
        {compact ? null : <span>Clipboard</span>}
      </Button>
    </Tip>
  );
}
