import { PlugZap } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { accessSummary } from '@/lib/access-summary';
import { classifyAccess } from '@/lib/classify-access';
import { mapAccessError } from '@/lib/map-access-error';
import { searchAccessModules } from '@/lib/search-access-modules';

/**
 * Video slice 33 sidebar section (parity §36): every access module
 * with honest status, an address classifier, and human error
 * mapping with retry / edit-URL action buttons.
 */
export function VideoAccessSection({ onPlayUrl }: { onPlayUrl: (url: string) => void }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [address, setAddress] = useState('');
  const [errorText, setErrorText] = useState('');
  const modules = useMemo(() => searchAccessModules(query), [query]);
  const summary = useMemo(() => accessSummary(), []);
  const classified = useMemo(() => (address ? classifyAccess(address) : null), [address]);
  const mapped = useMemo(() => (errorText ? mapAccessError(errorText) : null), [errorText]);
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center gap-2 text-sm font-medium">
        <PlugZap className="size-4" /> {t('video.access.title')}
      </div>
      <p className="text-xs text-muted-foreground">
        {t('video.access.intro', {
          ready: summary.ready,
          partial: summary.partial,
          host: summary.host,
          statusOnly: summary['status-only'],
        })}
      </p>
      <Input
        value={address}
        onChange={(event) => setAddress(event.target.value)}
        placeholder={t('video.access.address')}
        aria-label={t('video.access.address')}
      />
      {classified ? (
        <div className="flex flex-col gap-1 text-sm">
          <span>
            {classified.module
              ? `${classified.module.label} · ${classified.module.status}`
              : classified.reason}
          </span>
          <span className="text-xs text-muted-foreground">
            {classified.displayUrl}
            {classified.hasCredentials ? ` · ${t('video.access.credentialsHidden')}` : ''}
          </span>
          <span className="text-xs text-muted-foreground">{classified.reason}</span>
          {classified.playable ? (
            <Button size="sm" onClick={() => onPlayUrl(address)}>
              {t('video.access.open')}
            </Button>
          ) : null}
        </div>
      ) : null}
      <Input
        value={errorText}
        onChange={(event) => setErrorText(event.target.value)}
        placeholder={t('video.access.error')}
        aria-label={t('video.access.error')}
      />
      {mapped ? (
        <div className="flex flex-col gap-1 text-sm">
          <span>{mapped.message}</span>
          <div className="flex gap-1">
            {mapped.actions.includes('retry') && address ? (
              <Button size="sm" variant="outline" onClick={() => onPlayUrl(address)}>
                {t('video.access.retry')}
              </Button>
            ) : null}
            {mapped.actions.includes('edit-url') ? (
              <Button size="sm" variant="outline" onClick={() => setErrorText('')}>
                {t('video.access.editUrl')}
              </Button>
            ) : null}
            {mapped.actions.includes('credentials') ? (
              <span className="text-xs text-muted-foreground">
                {t('video.access.credentialsHint')}
              </span>
            ) : null}
          </div>
        </div>
      ) : null}
      <Input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={t('video.access.search')}
        aria-label={t('video.access.search')}
      />
      {modules.map((accessModule) => (
        <Tip key={accessModule.id} content={accessModule.note}>
          <div className="flex items-baseline justify-between gap-2 text-sm">
            <span>{accessModule.label}</span>
            <span className="text-xs text-muted-foreground">
              {accessModule.kind} · {accessModule.status}
            </span>
          </div>
        </Tip>
      ))}
      {modules.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t('video.access.empty')}</p>
      ) : null}
    </section>
  );
}
