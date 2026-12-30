import { Tip } from '@dockflow/lib/components/Tip';
import { Button } from '@dockflow/lib/components/ui/button';
import type {
  BrowserTabGroup,
  BrowserTabGroupColor,
} from '@dockflow/plugin-browser/functions/browser-tab-groups/browser-tab-group';
import { useTranslation } from 'react-i18next';

const TAB_GROUP_COLOR_HEX: Record<BrowserTabGroupColor, string> = {
  grey: '#6b7280',
  blue: '#2563eb',
  red: '#dc2626',
  yellow: '#ca8a04',
  green: '#059669',
  pink: '#db2777',
  purple: '#7c3aed',
  cyan: '#0891b2',
  orange: '#ea580c',
};

interface BrowserTabGroupsBarProps {
  groups: BrowserTabGroup[];
  /** tab count per group id */
  counts: Record<string, number>;
  currentGroupId: string | null;
  onOpenGroup: (group: BrowserTabGroup) => void;
  onAddCurrentTab: () => void;
  onRemoveCurrentTab: () => void;
  onDeleteGroup: (group: BrowserTabGroup) => void;
}

/**
 * Named tab groups strip (PLAN row 77): coloured group chips with tab
 * counts; the current tab's group is highlighted. Click opens the
 * group's tabs, × deletes the group (tabs stay open), + groups this tab.
 * Toggleable via `browser.tabGroups`.
 */
export function BrowserTabGroupsBar(props: BrowserTabGroupsBarProps) {
  const { t } = useTranslation();
  return (
    <nav
      aria-label={t('browser.tabGroups')}
      data-testid="browser-tab-groups"
      className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-border px-2 py-1"
    >
      <span className="px-1 text-caption font-medium opacity-60">{t('browser.tabGroups')}</span>
      {props.groups.map((group) => {
        const current = group.id === props.currentGroupId;
        return (
          <span
            key={group.id}
            className="flex shrink-0 items-center gap-0.5 rounded-(--button-radius) px-1"
            style={{
              backgroundColor: `color-mix(in oklch, ${TAB_GROUP_COLOR_HEX[group.color]} ${current ? 28 : 14}%, transparent)`,
            }}
          >
            <Tip content={t('browser.tabGroupOpen')}>
              <Button
                variant="ghost"
                size="sm"
                type="button"
                className="h-6 gap-1.5 px-1.5 text-xs"
                aria-current={current || undefined}
                onClick={() => props.onOpenGroup(group)}
              >
                <span
                  aria-hidden="true"
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: TAB_GROUP_COLOR_HEX[group.color] }}
                />
                <span className="font-medium">{group.name}</span>
                <span className="opacity-60">
                  {t('browser.tabGroupCount', { count: props.counts[group.id] ?? 0 })}
                </span>
              </Button>
            </Tip>
            <Tip content={t('browser.tabGroupDelete')}>
              <Button
                variant="ghost"
                size="sm"
                type="button"
                aria-label={`${t('browser.tabGroupDelete')}: ${group.name}`}
                className="h-6 px-1 text-xs opacity-60"
                onClick={() => props.onDeleteGroup(group)}
              >
                ×
              </Button>
            </Tip>
          </span>
        );
      })}
      <Button
        variant="ghost"
        size="sm"
        type="button"
        className="h-6 shrink-0 px-1.5 text-xs"
        onClick={props.onAddCurrentTab}
      >
        + {t('browser.tabGroupAdd')}
      </Button>
      {props.currentGroupId ? (
        <Button
          variant="ghost"
          size="sm"
          type="button"
          className="h-6 shrink-0 px-1.5 text-xs opacity-70"
          onClick={props.onRemoveCurrentTab}
        >
          {t('browser.tabGroupRemoveTab')}
        </Button>
      ) : null}
    </nav>
  );
}
