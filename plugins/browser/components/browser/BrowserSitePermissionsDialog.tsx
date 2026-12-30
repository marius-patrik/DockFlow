import { Button } from '@dockflow/lib/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@dockflow/lib/components/ui/dialog';
import { Switch } from '@dockflow/lib/components/ui/switch';
import { BrowserIcons } from '@dockflow/plugin-browser/components/browser/icons';
import {
  SITE_PERMISSION_KEYS,
  type SitePermissionKey,
  type SitePermissions,
} from '@dockflow/plugin-browser/functions/browser-permissions/site-permission-keys';
import { siteIdentity } from '@dockflow/plugin-browser/functions/browser-url/site-identity';
import { useTranslation } from 'react-i18next';

interface BrowserSitePermissionsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  url: string;
  isPrivate: boolean;
  permissions: SitePermissions;
  onChange: (key: SitePermissionKey, allowed: boolean) => void;
  onReset: () => void;
}

/**
 * Per-site permissions: every switch maps to a real enforcement point
 * (popup/download/autofill gates in the page-event bridge, device
 * features via the iframe Permissions-Policy). Private tabs keep the
 * choices for the tab only and never persist them.
 */
export function BrowserSitePermissionsDialog(props: BrowserSitePermissionsDialogProps) {
  const { t } = useTranslation();
  const identity = siteIdentity(props.url);
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {identity.kind === 'secure' ? (
              <BrowserIcons.lock className="size-4" />
            ) : (
              <BrowserIcons.earth className="size-4" />
            )}
            {t('browser.sitePermissions')}
            {identity.host ? <span className="font-normal opacity-70">{identity.host}</span> : null}
          </DialogTitle>
          <DialogDescription>
            {t(`browser.identity.${identity.kind}`)}
            {props.isPrivate ? ` ${t('browser.sitePermissionsPrivate')}` : ''}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2 py-2">
          {SITE_PERMISSION_KEYS.map((key) => (
            <div key={key} className="flex items-center justify-between gap-3 text-sm">
              <span>
                {t(`browser.permission.${key}`)}
                <span className="block text-caption opacity-60">
                  {t(`browser.permission.${key}Hint`)}
                </span>
              </span>
              <Switch
                aria-label={t(`browser.permission.${key}`)}
                checked={props.permissions[key]}
                onCheckedChange={(checked) => props.onChange(key, checked)}
              />
            </div>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={props.onReset}>
            {t('browser.sitePermissionsReset')}
          </Button>
          <Button onClick={() => props.onOpenChange(false)}>{t('browser.close')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
