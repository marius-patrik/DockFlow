import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { Alert, AlertDescription, AlertTitle } from '@dockflow/lib/components/ui/alert';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@dockflow/lib/components/ui/dialog';
import { Input } from '@dockflow/lib/components/ui/input';
import { Label } from '@dockflow/lib/components/ui/label';
import { toast } from '@dockflow/lib/components/ui/toast';
import {
  buildEncryptedExport,
  decryptItemPayload,
  type EncryptedExport,
  encryptItemPayload,
  openEncryptedExport,
} from '@dockflow/plugin-keychain/functions/keychain-crypto';
import type { DecryptedItem } from '@dockflow/plugin-keychain/functions/keychain-types';
import {
  analyseImport,
  type ImportedItem,
  type ImportReport,
  parseImport,
  toPlaintextCsv,
} from '@dockflow/plugin-keychain/functions/keychain-vault';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, Upload } from './icon';

function download(filename: string, content: string, mime = 'application/json') {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

/**
 * Import (Bitwarden JSON / CSV / Dockflow encrypted export) and export
 * (encrypted JSON with its own password, or plaintext CSV behind an
 * explicit warning) dialog. Parsed items are handed to `onImport`, which
 * encrypts + persists them.
 */
export function ImportExportDialog({
  open,
  onOpenChange,
  vaultKey,
  items,
  onImport,
  onUndoImport,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  vaultKey: Uint8Array | null;
  items: DecryptedItem[];
  onImport: (items: ImportedItem[]) => Promise<{ created: number; ids: string[] }>;
  onUndoImport: (ids: string[]) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [exportPassword, setExportPassword] = useState('');
  const [importPassword, setImportPassword] = useState('');
  const [pendingEncrypted, setPendingEncrypted] = useState<EncryptedExport | null>(null);
  const [pendingReport, setPendingReport] = useState<ImportReport | null>(null);
  const [plaintextConfirmed, setPlaintextConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const finishImport = async (imported: ImportedItem[], skipped = 0) => {
    setBusy(true);
    try {
      const { created, ids } = await onImport(imported);
      toast.add({
        title:
          skipped > 0
            ? t('keychain.import.doneSkipped', {
                defaultValue: 'Imported {{count}} items, skipped {{skipped}}',
                count: created,
                skipped,
              })
            : t('keychain.import.done', {
                defaultValue: 'Imported {{count}} items',
                count: created,
              }),
        actionProps:
          ids.length > 0
            ? {
                children: t('keychain.import.undo', { defaultValue: 'Undo import' }),
                onClick: () => {
                  fireAndForget(
                    'undo keychain import',
                    onUndoImport(ids).then(() =>
                      toast.add({
                        title: t('keychain.import.undone', { defaultValue: 'Import undone' }),
                      }),
                    ),
                  );
                },
              }
            : undefined,
      });
      setPendingReport(null);
      onOpenChange(false);
    } catch (error) {
      toast.add({
        title: t('keychain.import.failed', { defaultValue: 'Import failed' }),
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setBusy(false);
    }
  };

  /** Every import previews first (UX §1): counts + sample titles, then choose. */
  const reviewImport = async (imported: ImportedItem[]) => {
    setPendingReport(analyseImport(imported, items));
  };

  const handleFile = async (file: File) => {
    const text = await file.text();
    try {
      const parsed = JSON.parse(text) as Partial<EncryptedExport>;
      if (parsed.format === 'dockflow-keychain-export') {
        setPendingEncrypted(parsed as EncryptedExport);
        return;
      }
    } catch {
      // Not JSON: fall through to CSV / Bitwarden detection.
    }
    try {
      await reviewImport(parseImport(text, file.name));
    } catch (error) {
      toast.add({
        title: t('keychain.import.failed', { defaultValue: 'Import failed' }),
        description: error instanceof Error ? error.message : undefined,
      });
    }
  };

  const decryptPending = async () => {
    if (!pendingEncrypted || !vaultKey) return;
    setBusy(true);
    try {
      const exportKey = await openEncryptedExport(pendingEncrypted, importPassword);
      const imported: ImportedItem[] = pendingEncrypted.items.map((item) => ({
        type: item.type,
        title: item.title,
        username: item.username,
        urls: item.urls,
        folder: item.folder,
        tags: item.tags,
        favourite: item.favourite,
        payload: decryptItemPayload(exportKey, item.id, item.type, item.encryptedPayload),
      }));
      exportKey.fill(0);
      setPendingEncrypted(null);
      setImportPassword('');
      await reviewImport(imported);
    } catch {
      toast.add({
        title: t('keychain.import.wrongPassword', {
          defaultValue: 'Wrong export password or corrupt file',
        }),
      });
    } finally {
      setBusy(false);
    }
  };

  const exportEncrypted = async () => {
    if (!vaultKey) return;
    setBusy(true);
    try {
      const data = await buildEncryptedExport(
        vaultKey,
        items
          .filter((item) => !item.record.trashedAt)
          .map((item) => ({
            id: item.record.id,
            type: item.record.type,
            title: item.record.title,
            username: item.record.username,
            urls: item.record.urls,
            folder: item.record.folder,
            tags: item.record.tags,
            favourite: item.record.favourite,
            // Re-encrypt so the export is self-contained even if the
            // in-memory record ciphertext is stale.
            encryptedPayload: encryptItemPayload(
              vaultKey,
              item.record.id,
              item.record.type,
              item.payload,
            ),
          })),
        exportPassword,
      );
      download('dockflow-keychain-export.json', JSON.stringify(data, null, 2));
      setExportPassword('');
      onOpenChange(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {t('keychain.importExport.title', { defaultValue: 'Import / export' })}
          </DialogTitle>
          <DialogDescription>
            {t('keychain.importExport.description', {
              defaultValue:
                'Import a Bitwarden JSON or CSV export, or export this vault. Encrypted exports need their own password to open.',
            })}
          </DialogDescription>
        </DialogHeader>

        <div className="flex min-w-0 flex-col gap-4">
          <section className="flex min-w-0 flex-col gap-2">
            <h3 className="text-sm font-medium">
              {t('keychain.import.title', { defaultValue: 'Import' })}
            </h3>
            <Button
              variant="outline"
              className="w-full max-w-full min-w-0 shrink whitespace-normal"
              disabled={busy}
              onClick={() => fileRef.current?.click()}
            >
              <Upload className="size-4" />
              {t('keychain.import.chooseFile', {
                defaultValue: 'Choose Bitwarden JSON / CSV / encrypted export…',
              })}
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".json,.csv,text/csv,application/json"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) void handleFile(file);
              }}
            />
            {pendingEncrypted ? (
              <div className="flex flex-wrap items-end gap-1.5">
                <div className="flex min-w-0 flex-1 basis-48 flex-col gap-1">
                  <Label htmlFor="keychain-import-export-password" className="text-xs">
                    {t('keychain.import.exportPassword', { defaultValue: 'Export password' })}
                  </Label>
                  <Input
                    id="keychain-import-export-password"
                    type="password"
                    className="h-8"
                    value={importPassword}
                    onChange={(event) => setImportPassword(event.target.value)}
                  />
                </div>
                <Button
                  size="sm"
                  className="h-8 max-w-full min-w-0 shrink whitespace-normal"
                  disabled={busy || !importPassword}
                  onClick={() => void decryptPending()}
                >
                  {t('keychain.import.decrypt', { defaultValue: 'Decrypt & import' })}
                </Button>
              </div>
            ) : null}
            {pendingReport ? (
              <Alert>
                <AlertTitle>
                  {t('keychain.import.report', {
                    defaultValue:
                      '{{fresh}} new · {{duplicates}} duplicates · {{conflicts}} conflicts',
                    fresh: pendingReport.fresh,
                    duplicates: pendingReport.duplicates,
                    conflicts: pendingReport.conflicts,
                  })}
                </AlertTitle>
                <AlertDescription className="flex flex-col gap-2">
                  <span>
                    {t('keychain.import.reportHint', {
                      defaultValue:
                        'Duplicates match a vault item exactly. Conflicts share the account but differ — importing everything keeps both copies.',
                    })}
                  </span>
                  {pendingReport.entries
                    .filter((entry) => entry.status !== 'duplicate')
                    .slice(0, 5)
                    .map((entry) => (
                      <span
                        key={`preview-${entry.item.title}-${entry.item.username}`}
                        className="truncate"
                      >
                        {entry.item.title}
                        {entry.item.username ? ` (${entry.item.username})` : ''}
                      </span>
                    ))}
                  <span className="flex flex-wrap gap-1.5">
                    <Button
                      size="sm"
                      disabled={busy || pendingReport.fresh === 0}
                      onClick={() =>
                        void finishImport(
                          pendingReport.entries
                            .filter((entry) => entry.status === 'new')
                            .map((entry) => entry.item),
                          pendingReport.duplicates + pendingReport.conflicts,
                        )
                      }
                    >
                      {t('keychain.import.importNewOnly', {
                        defaultValue: 'Import new only',
                      })}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() =>
                        void finishImport(pendingReport.entries.map((entry) => entry.item))
                      }
                    >
                      {t('keychain.import.importEverything', {
                        defaultValue: 'Import everything',
                      })}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => setPendingReport(null)}
                    >
                      {t('keychain.import.cancelPreview', { defaultValue: 'Cancel' })}
                    </Button>
                  </span>
                </AlertDescription>
              </Alert>
            ) : null}
          </section>

          <section className="flex min-w-0 flex-col gap-2">
            <h3 className="text-sm font-medium">
              {t('keychain.export.encryptedTitle', { defaultValue: 'Encrypted export' })}
            </h3>
            <div className="flex flex-wrap items-end gap-1.5">
              <div className="flex min-w-0 flex-1 basis-48 flex-col gap-1">
                <Label htmlFor="keychain-export-password" className="text-xs">
                  {t('keychain.export.password', { defaultValue: 'Export password' })}
                </Label>
                <Input
                  id="keychain-export-password"
                  type="password"
                  className="h-8"
                  autoComplete="new-password"
                  value={exportPassword}
                  onChange={(event) => setExportPassword(event.target.value)}
                />
              </div>
              <Button
                size="sm"
                className="h-8 max-w-full min-w-0 shrink whitespace-normal"
                disabled={busy || exportPassword.length < 10 || !vaultKey}
                onClick={() => void exportEncrypted()}
              >
                <Download className="size-3.5" />
                {t('keychain.export.download', { defaultValue: 'Export' })}
              </Button>
            </div>
            {exportPassword.length > 0 && exportPassword.length < 10 ? (
              <p className="text-xs text-destructive">
                {t('keychain.create.tooShort', { defaultValue: 'Use at least 10 characters.' })}
              </p>
            ) : null}
          </section>

          <section className="flex min-w-0 flex-col gap-2">
            <h3 className="text-sm font-medium">
              {t('keychain.export.plaintextTitle', { defaultValue: 'Plaintext CSV export' })}
            </h3>
            <Alert variant="destructive">
              <AlertTitle>
                {t('keychain.export.plaintextWarningTitle', {
                  defaultValue: 'Anyone with this file has your passwords',
                })}
              </AlertTitle>
              <AlertDescription>
                {t('keychain.export.plaintextWarning', {
                  defaultValue:
                    'The CSV is not encrypted. Only export on a trusted device and delete the file after importing elsewhere.',
                })}
              </AlertDescription>
            </Alert>
            <label className="flex min-w-0 items-start gap-2 text-sm">
              <Checkbox
                className="mt-0.5 shrink-0"
                checked={plaintextConfirmed}
                onCheckedChange={(event) => setPlaintextConfirmed(event)}
              />
              {t('keychain.export.plaintextConfirm', {
                defaultValue: 'I understand this file is unencrypted',
              })}
            </label>
            <Button
              variant="destructive"
              className="w-full max-w-full min-w-0 shrink whitespace-normal"
              disabled={!plaintextConfirmed || busy}
              onClick={() => {
                download('dockflow-keychain.csv', toPlaintextCsv(items), 'text/csv');
                setPlaintextConfirmed(false);
                onOpenChange(false);
              }}
            >
              <Download className="size-4" />
              {t('keychain.export.plaintextDownload', { defaultValue: 'Download plaintext CSV' })}
            </Button>
          </section>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('keychain.close', { defaultValue: 'Close' })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
