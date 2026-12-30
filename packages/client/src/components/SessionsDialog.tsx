import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { toast } from '@/components/ui/toast';
import { listSessions, revokeSession, useSession } from '@/lib/auth-client';
import { describeSessionDevice } from '@/lib/auth-form/describe-session-device';
import { formatAbsoluteDateTime } from '@/lib/date-time/format-absolute-date-time';
import { getAccountLocale } from '@/lib/date-time/get-account-locale';

import { orderSessions } from '../lib/session/order-sessions';
interface SessionRow {
  id: string;
  token: string;
  userAgent?: string | null;
  ipAddress?: string | null;
  createdAt: string | Date;
  expiresAt: string | Date;
}

/**
 * Devices/sessions list with revoke (UX §17 account menu): every
 * signed-in session for the account, the current one marked, each
 * other session revocable with the consequence stated. Revoking
 * signs that device out on its next request; work there is kept.
 */
export function SessionsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const { data: session } = useSession();
  const [rows, setRows] = useState<SessionRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    const result = await listSessions();
    if (result.error) {
      setError(result.error.message ?? 'Could not load sessions.');
      setRows([]);
      return;
    }
    setRows((result.data ?? []) as SessionRow[]);
  }, []);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  const revoke = async (row: SessionRow) => {
    setRevoking(row.id);
    const result = await revokeSession({ token: row.token });
    setRevoking(null);
    if (result.error) {
      toast.add({ title: result.error.message ?? 'Could not revoke that session.' });
      return;
    }
    toast.add({
      title: t('sessions.revoked', {
        device: describeSessionDevice(row.userAgent),
        defaultValue: '{{device}} signed out.',
      }),
    });
    await load();
  };

  const orderedRows = rows === null ? null : orderSessions(rows, session?.session.id);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('sessions.title', { defaultValue: 'Devices and sessions' })}</DialogTitle>
          <DialogDescription>
            {t('sessions.description', {
              defaultValue:
                'Everywhere this account is signed in. Revoking a session signs that device out; its local work is kept.',
            })}
          </DialogDescription>
        </DialogHeader>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : orderedRows === null ? (
          <p role="status" className="text-sm text-muted-foreground">
            {t('sessions.loading', { defaultValue: 'Loading sessions…' })}
          </p>
        ) : orderedRows.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t('sessions.empty', { defaultValue: 'No active sessions.' })}
          </p>
        ) : (
          <ul className="grid max-h-[50vh] gap-2 overflow-y-auto">
            {orderedRows.map((row) => {
              const current = session?.session.id === row.id;
              return (
                <li
                  key={row.id}
                  className="flex items-start justify-between gap-3 rounded-lg border border-border p-3"
                >
                  <div className="grid min-w-0 gap-0.5">
                    <p className="text-sm font-medium">
                      {describeSessionDevice(row.userAgent)}
                      {current ? (
                        <span className="ms-2 text-xs font-normal text-muted-foreground">
                          {t('sessions.current', { defaultValue: 'This device' })}
                        </span>
                      ) : null}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t('sessions.since', {
                        date: formatAbsoluteDateTime(
                          new Date(row.createdAt),
                          getAccountLocale().locale,
                          getAccountLocale().timeZone,
                        ),
                        defaultValue: 'Signed in {{date}}',
                      })}
                      {row.ipAddress ? ` · ${row.ipAddress}` : ''}
                    </p>
                  </div>
                  {current ? null : (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={revoking === row.id}
                      onClick={() => void revoke(row)}
                    >
                      {revoking === row.id
                        ? t('sessions.revoking', { defaultValue: 'Revoking…' })
                        : t('sessions.revoke', { defaultValue: 'Revoke' })}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
