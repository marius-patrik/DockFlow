import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import {
  type BookmarkImportPreview,
  parseBookmarksHtml,
} from '@/lib/import-centre/parse-bookmarks-html';
import { type GitRepoImportPreview, parseGitRepoUrl } from '@/lib/import-centre/parse-git-repo-url';
import {
  parseVscodeSettings,
  type VscodeImportPreview,
} from '@/lib/import-centre/parse-vscode-settings';
import { openPanel } from '@/lib/layout';
import { getSettingsValues, updateSettingsValues } from '@/lib/settings';
import { useTRPCClient } from '@/lib/trpc';

/**
 * Import / migrate centre (UX §1): VS Code settings/theme, browser
 * bookmarks, Bitwarden export and existing git repos — every flow
 * previews exactly what will change before applying, and every apply
 * offers Undo that reverses precisely what it created.
 */
export function ImportCentre() {
  const { t } = useTranslation();
  const client = useTRPCClient();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [vscode, setVscode] = useState<VscodeImportPreview | null>(null);
  const [vscodeUndo, setVscodeUndo] = useState<Record<string, unknown> | null>(null);
  const [bookmarks, setBookmarks] = useState<BookmarkImportPreview | null>(null);
  const [bookmarkUndo, setBookmarkUndo] = useState<number[] | null>(null);
  const [repoInput, setRepoInput] = useState('');
  const [repo, setRepo] = useState<GitRepoImportPreview | null>(null);
  const [repoUndo, setRepoUndo] = useState<GitRepoImportPreview | null>(null);
  const vscodeFile = useRef<HTMLInputElement>(null);
  const bookmarksFile = useRef<HTMLInputElement>(null);

  const fail = (error: unknown) =>
    toast.add({
      title: t('importCentre.failed', { defaultValue: 'Import failed' }),
      description: error instanceof Error ? error.message : String(error),
    });

  const readFile = async (file: File | undefined, parse: (text: string) => void) => {
    if (!file) return;
    try {
      parse(await file.text());
    } catch (error) {
      fail(error);
    }
  };

  const applyVscode = () => {
    if (!vscode) return;
    const current = getSettingsValues();
    const previous: Record<string, unknown> = {};
    for (const key of Object.keys(vscode.patch)) previous[key] = current[key];
    updateSettingsValues(vscode.patch);
    setVscodeUndo(previous);
    toast.add({
      title: t('importCentre.vscodeApplied', {
        defaultValue: 'Imported {{count}} VS Code settings',
        count: vscode.mapped.length,
      }),
    });
  };

  const applyBookmarks = async () => {
    if (!bookmarks) return;
    setBusy(true);
    try {
      const existing = await client.browser.bookmarks.list.query();
      const existingUrls = new Set(existing.map((entry) => entry.url));
      const createdIds: number[] = [];
      for (const bookmark of bookmarks.bookmarks) {
        const created = await client.browser.bookmarks.add.mutate(bookmark);
        if (!existingUrls.has(bookmark.url)) createdIds.push(created.id);
      }
      setBookmarkUndo(createdIds);
      toast.add({
        title: t('importCentre.bookmarksApplied', {
          defaultValue: 'Imported {{count}} bookmarks',
          count: createdIds.length,
        }),
      });
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  };

  const applyRepo = async () => {
    if (!repo) return;
    setBusy(true);
    try {
      await client.repos.clone.mutate({ owner: repo.owner, repo: repo.repo });
      setRepoUndo(repo);
      toast.add({
        title: t('importCentre.repoApplied', {
          defaultValue: 'Cloned {{fullName}} into the workspace',
          fullName: repo.fullName,
        }),
      });
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  };

  const section = 'flex flex-col gap-2 rounded-lg border border-border p-3';
  const previewList = 'max-h-32 overflow-y-auto text-xs text-muted-foreground';

  return (
    <>
      <div className="pointer-events-auto flex max-w-md flex-col items-center gap-1.5 rounded-lg border border-dashed border-border bg-card px-4 py-3">
        <p className="text-sm font-medium">
          {t('importCentre.title', { defaultValue: 'Import from another app' })}
        </p>
        <p className="text-xs leading-ui text-muted-foreground">
          {t('importCentre.hint', {
            defaultValue:
              'VS Code settings, browser bookmarks, Bitwarden, or a git repo — preview first, undo after.',
          })}
        </p>
        <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
          {t('importCentre.open', { defaultValue: 'Import…' })}
        </Button>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {t('importCentre.title', { defaultValue: 'Import from another app' })}
            </DialogTitle>
            <DialogDescription>
              {t('importCentre.description', {
                defaultValue:
                  'Nothing changes until you apply a preview. Every import can be undone.',
              })}
            </DialogDescription>
          </DialogHeader>

          <div className={section}>
            <p className="text-sm font-medium">VS Code settings / theme</p>
            <input
              ref={vscodeFile}
              type="file"
              accept=".json,application/json"
              className="hidden"
              aria-label="VS Code settings.json"
              onChange={(event) =>
                void readFile(event.target.files?.[0], (text) =>
                  setVscode(parseVscodeSettings(text)),
                )
              }
            />
            <Button
              size="sm"
              variant="outline"
              className="self-start"
              onClick={() => vscodeFile.current?.click()}
            >
              {t('importCentre.chooseVscode', { defaultValue: 'Choose settings.json…' })}
            </Button>
            {vscode ? (
              <>
                <div className={previewList}>
                  {vscode.theme ? <p>Theme: {vscode.theme} (preview only)</p> : null}
                  {vscode.mapped.map((entry) => (
                    <p key={entry.vscodeKey}>
                      {entry.dockflowKey} = {JSON.stringify(entry.value)}
                    </p>
                  ))}
                  {vscode.skipped.length ? (
                    <p>Skipped (no Dockflow equivalent): {vscode.skipped.join(', ')}</p>
                  ) : null}
                </div>
                {vscodeUndo ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="self-start"
                    onClick={() => {
                      updateSettingsValues(vscodeUndo);
                      setVscodeUndo(null);
                    }}
                  >
                    {t('importCentre.undo', { defaultValue: 'Undo import' })}
                  </Button>
                ) : (
                  <Button size="sm" className="self-start" onClick={applyVscode}>
                    {t('importCentre.apply', { defaultValue: 'Apply import' })}
                  </Button>
                )}
              </>
            ) : null}
          </div>

          <div className={section}>
            <p className="text-sm font-medium">
              {t('importCentre.bookmarks', { defaultValue: 'Browser bookmarks' })}
            </p>
            <input
              ref={bookmarksFile}
              type="file"
              accept=".html,text/html"
              className="hidden"
              aria-label="Bookmarks HTML export"
              onChange={(event) =>
                void readFile(event.target.files?.[0], (text) =>
                  setBookmarks(parseBookmarksHtml(text)),
                )
              }
            />
            <Button
              size="sm"
              variant="outline"
              className="self-start"
              onClick={() => bookmarksFile.current?.click()}
            >
              {t('importCentre.chooseBookmarks', { defaultValue: 'Choose bookmarks export…' })}
            </Button>
            {bookmarks ? (
              <>
                <div className={previewList}>
                  <p>
                    {bookmarks.bookmarks.length} bookmarks
                    {bookmarks.skipped ? `, ${bookmarks.skipped} skipped` : ''}
                  </p>
                  {bookmarks.bookmarks.slice(0, 20).map((bookmark) => (
                    <p key={bookmark.url}>
                      {bookmark.folder ? `${bookmark.folder} / ` : ''}
                      {bookmark.title} — {bookmark.url}
                    </p>
                  ))}
                </div>
                {bookmarkUndo ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="self-start"
                    disabled={busy}
                    onClick={() => {
                      setBusy(true);
                      void Promise.all(
                        bookmarkUndo.map((id) => client.browser.bookmarks.remove.mutate({ id })),
                      )
                        .then(() => setBookmarkUndo(null))
                        .catch(fail)
                        .finally(() => setBusy(false));
                    }}
                  >
                    {t('importCentre.undo', { defaultValue: 'Undo import' })}
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    className="self-start"
                    disabled={busy}
                    onClick={() => void applyBookmarks()}
                  >
                    {t('importCentre.apply', { defaultValue: 'Apply import' })}
                  </Button>
                )}
              </>
            ) : null}
          </div>

          <div className={section}>
            <p className="text-sm font-medium">Bitwarden / passwords</p>
            <p className="text-xs text-muted-foreground">
              {t('importCentre.bitwardenHint', {
                defaultValue:
                  'Password imports happen inside the unlocked Keychain, with a duplicate/conflict preview and Undo.',
              })}
            </p>
            <Button
              size="sm"
              variant="outline"
              className="self-start"
              onClick={() => {
                setOpen(false);
                openPanel('keychain');
              }}
            >
              {t('importCentre.openKeychain', { defaultValue: 'Open Keychain import' })}
            </Button>
          </div>

          <div className={section}>
            <p className="text-sm font-medium">
              {t('importCentre.gitRepo', { defaultValue: 'Existing git repository' })}
            </p>
            <div className="flex gap-2">
              <Input
                value={repoInput}
                onChange={(event) => {
                  setRepoInput(event.target.value);
                  setRepo(null);
                }}
                placeholder="owner/repo or https://github.com/owner/repo.git"
                aria-label="Git repository"
              />
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  try {
                    setRepo(parseGitRepoUrl(repoInput));
                  } catch (error) {
                    fail(error);
                  }
                }}
              >
                {t('importCentre.preview', { defaultValue: 'Preview' })}
              </Button>
            </div>
            {repo ? (
              <>
                <p className="text-xs text-muted-foreground">
                  Clone {repo.fullName} into the workspace and make it the active repo.
                </p>
                {repoUndo ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="self-start"
                    disabled={busy}
                    onClick={() => {
                      setBusy(true);
                      void client.repos.removeClone
                        .mutate({ owner: repoUndo.owner, repo: repoUndo.repo })
                        .then(() => setRepoUndo(null))
                        .catch(fail)
                        .finally(() => setBusy(false));
                    }}
                  >
                    {t('importCentre.undo', { defaultValue: 'Undo import' })}
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    className="self-start"
                    disabled={busy}
                    onClick={() => void applyRepo()}
                  >
                    {t('importCentre.clone', { defaultValue: 'Clone repository' })}
                  </Button>
                )}
              </>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
