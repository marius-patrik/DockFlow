import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { Button } from '@dockflow/lib/components/ui/button';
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
import { getAccountLocale } from '@dockflow/lib/date-time/account-locale';
import {
  type SharedItemView,
  sharedItemView,
} from '@dockflow/plugin-keychain/functions/keychain-sharing/shared-item-view';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { openKeychainShare } from '../functions/keychain-sharing/open-keychain-share';
import { parseKeychainShareLink } from '../functions/keychain-sharing/parse-keychain-share-link';
import { getKeychainHost } from './keychain-host/get-keychain-host';

interface RedeemedShare {
  title: string;
  expiresAt: string;
  viewsRemaining: number | null;
  view: SharedItemView;
}

/**
 * Recipient side of a keychain share link (`#keychain-share=token.key`):
 * mounted once in the shell so the link works signed out, with no vault.
 * The fragment is cleared from the URL before redeeming so the key does
 * not linger in history; the server returns ciphertext only and the
 * payload opens locally with the fragment key.
 */
export function KeychainShareRedeemHost() {
  const { t } = useTranslation();
  const client = getKeychainHost().useKeychainClient();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [share, setShare] = useState<RedeemedShare | null>(null);
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const handledRef = useRef<string | null>(null);

  const redeem = useCallback(
    async (token: string, shareKey: string) => {
      setOpen(true);
      setBusy(true);
      setError(null);
      setShare(null);
      setRevealed(new Set());
      try {
        const redeemed = await client.keychain.shares.redeem.mutate({ token });
        const plain = openKeychainShare(redeemed.encryptedPayload, shareKey, redeemed.itemId);
        setShare({
          title: redeemed.title,
          expiresAt: redeemed.expiresAt,
          viewsRemaining: redeemed.viewsRemaining,
          view: sharedItemView(plain),
        });
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : String(cause));
      } finally {
        setBusy(false);
      }
    },
    [client],
  );

  useEffect(() => {
    const check = () => {
      const parsed = parseKeychainShareLink(window.location.hash);
      if (!parsed || handledRef.current === parsed.token) return;
      handledRef.current = parsed.token;
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
      fireAndForget('redeem keychain share link', redeem(parsed.token, parsed.shareKey));
    };
    check();
    window.addEventListener('hashchange', check);
    return () => window.removeEventListener('hashchange', check);
  }, [redeem]);

  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(t('keychain.shareCopied', { defaultValue: 'Copied' }));
    } catch {
      toast.error(t('keychain.shareCopyFailed', { defaultValue: 'Could not copy' }));
    }
  };

  const fieldRow = (label: string, value: string, secret: boolean) => (
    <ShareFieldRow
      key={`${label}:${value}`}
      label={label}
      value={value}
      secret={secret}
      revealed={revealed.has(label)}
      onToggleReveal={() =>
        setRevealed((prev) => {
          const next = new Set(prev);
          if (next.has(label)) next.delete(label);
          else next.add(label);
          return next;
        })
      }
      onCopy={() => void copy(value)}
    />
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {share
              ? t('keychain.shareReceivedTitle', {
                  defaultValue: 'Shared with you: {{title}}',
                  title: share.view.title ?? share.title,
                })
              : t('keychain.shareReceivedTitleFallback', { defaultValue: 'Shared item' })}
          </DialogTitle>
          <DialogDescription>
            {busy
              ? t('keychain.shareOpening', { defaultValue: 'Opening shared item…' })
              : error
                ? t('keychain.shareOpenFailed', {
                    defaultValue: 'This share link could not be opened: {{reason}}',
                    reason: error,
                  })
                : share
                  ? t('keychain.shareReceivedDescription', {
                      defaultValue:
                        'Expires {{expiry}}. Copy what you need now — this link may not open again.',
                      expiry: new Date(share.expiresAt).toLocaleString(getAccountLocale().locale, {
                        timeZone: getAccountLocale().timeZone,
                      }),
                    })
                  : null}
          </DialogDescription>
        </DialogHeader>
        {share ? (
          <div className="flex flex-col gap-2">
            {share.view.username
              ? fieldRow(
                  t('keychain.field.username', { defaultValue: 'Username' }),
                  share.view.username,
                  false,
                )
              : null}
            {share.view.urls.map((url) =>
              fieldRow(t('keychain.field.website', { defaultValue: 'Website' }), url, false),
            )}
            {share.view.fields.map((field) =>
              fieldRow(
                t(`keychain.field.${field.label}`, { defaultValue: field.label }),
                field.value,
                field.secret,
              ),
            )}
            {share.viewsRemaining !== null ? (
              <p className="text-xs text-muted-foreground">
                {t('keychain.shareViewsRemaining', {
                  defaultValue: '{{count}} views remaining after this one',
                  count: share.viewsRemaining,
                })}
              </p>
            ) : null}
          </div>
        ) : null}
        <DialogFooter>
          <Button type="button" onClick={() => setOpen(false)}>
            {t('keychain.shareDone', { defaultValue: 'Done' })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** One shared field: visible label associated with its read-only input. */
function ShareFieldRow({
  label,
  value,
  secret,
  revealed,
  onToggleReveal,
  onCopy,
}: {
  label: string;
  value: string;
  secret: boolean;
  revealed: boolean;
  onToggleReveal: () => void;
  onCopy: () => void;
}) {
  const { t } = useTranslation();
  const fieldId = useId();
  return (
    <div className="flex items-center gap-2">
      <Label htmlFor={fieldId} className="w-28 shrink-0 text-xs text-muted-foreground">
        {label}
      </Label>
      <Input
        id={fieldId}
        readOnly
        type={secret && !revealed ? 'password' : 'text'}
        value={value}
        className="h-7 min-w-0 flex-1 text-xs"
      />
      {secret ? (
        <Button type="button" size="sm" variant="outline" onClick={onToggleReveal}>
          {revealed
            ? t('keychain.shareHide', { defaultValue: 'Hide' })
            : t('keychain.shareReveal', { defaultValue: 'Reveal' })}
        </Button>
      ) : null}
      <Button type="button" size="sm" variant="outline" onClick={onCopy}>
        {t('keychain.shareCopy', { defaultValue: 'Copy' })}
      </Button>
    </div>
  );
}
