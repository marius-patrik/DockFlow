import { Button } from '@dockflow/lib/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@dockflow/lib/components/ui/dialog';
import { Input } from '@dockflow/lib/components/ui/input';
import type { SettingField } from '@dockflow/lib/settings';
import { useTranslation } from 'react-i18next';

export interface PendingDangerousSetting {
  field: SettingField;
  value: unknown;
  consequence: string;
}

/** Settings search dialog + dangerous-setting confirmation dialog. */
export function SettingsDialogs({
  searchOpen,
  onSearchOpenChange,
  search,
  onSearchChange,
  onShowMatches,
  pendingDanger,
  onPendingDangerChange,
  onConfirmDanger,
}: {
  searchOpen: boolean;
  onSearchOpenChange: (open: boolean) => void;
  search: string;
  onSearchChange: (value: string) => void;
  onShowMatches: () => void;
  pendingDanger: PendingDangerousSetting | null;
  onPendingDangerChange: (pending: PendingDangerousSetting | null) => void;
  onConfirmDanger: (pending: PendingDangerousSetting) => void;
}) {
  const { t } = useTranslation();
  const setSearchOpen = onSearchOpenChange;
  const setSearch = onSearchChange;
  const setPendingDanger = onPendingDangerChange;
  return (
    <>
      <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Search settings</DialogTitle>
          </DialogHeader>
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search settings…"
            autoFocus
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                onShowMatches();
                setSearchOpen(false);
              }
            }}
          />
          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => {
                setSearch('');
                setSearchOpen(false);
              }}
            >
              Clear
            </Button>
            <Button
              onClick={() => {
                onShowMatches();
                setSearchOpen(false);
              }}
            >
              Show matches
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={pendingDanger !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDanger(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {pendingDanger
                ? pendingDanger.value === true
                  ? t('settingsForm.dangerTurnOn', {
                      label: pendingDanger.field.label,
                      defaultValue: 'Turn on “{{label}}”?',
                    })
                  : pendingDanger.value === false
                    ? t('settingsForm.dangerTurnOff', {
                        label: pendingDanger.field.label,
                        defaultValue: 'Turn off “{{label}}”?',
                      })
                    : t('settingsForm.dangerSetNever', {
                        label: pendingDanger.field.label,
                        defaultValue: 'Set “{{label}}” to never?',
                      })
                : ''}
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">{pendingDanger?.consequence}</p>
          <p className="text-sm text-muted-foreground">
            {t('settingsForm.dangerReversible', {
              defaultValue: 'You can change this back at any time.',
            })}
          </p>
          <DialogFooter>
            <Button variant="ghost" autoFocus onClick={() => setPendingDanger(null)}>
              {t('settingsForm.dangerCancel', { defaultValue: 'Cancel' })}
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (pendingDanger) onConfirmDanger(pendingDanger);
                setPendingDanger(null);
              }}
            >
              {pendingDanger?.value === false
                ? t('settingsForm.dangerConfirmOff', { defaultValue: 'Turn it off' })
                : pendingDanger?.value === true
                  ? t('settingsForm.dangerConfirmOn', { defaultValue: 'Turn it on' })
                  : t('settingsForm.dangerConfirmNever', { defaultValue: 'Set to never' })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
