import { Menu } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { evaluateMenus } from '@/lib/evaluate-menus';
import { runCommandById } from '@/lib/run-command-by-id';
import { VIDEO_MENUS } from '@/lib/video-menus';

/**
 * Video slice 30 sidebar section (parity §33): the VLC menu tree.
 * Items are buttons running their registered command (#1819);
 * disabled items state why via tooltip and inline reason — never a
 * silent dead item.
 */
export function VideoMenusSection({ currentPath }: { currentPath: string }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const items = useMemo(
    () =>
      evaluateMenus({ hasMedia: currentPath.length > 0 }).filter(
        (menuItem) =>
          !query ||
          `${menuItem.menu} ${menuItem.label} ${menuItem.commandId}`
            .toLowerCase()
            .includes(query.toLowerCase()),
      ),
    [currentPath, query],
  );
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center gap-2 text-sm font-medium">
        <Menu className="size-4" /> {t('video.menus.title')}
      </div>
      <p className="text-xs text-muted-foreground">{t('video.menus.intro')}</p>
      <Input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={t('video.menus.search')}
        aria-label={t('video.menus.search')}
      />
      {VIDEO_MENUS.map((menu) => {
        const menuItems = items.filter((menuItem) => menuItem.menu === menu.id);
        if (menuItems.length === 0) return null;
        return (
          <div key={menu.id} className="flex flex-col gap-1">
            <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {menu.label}
            </div>
            {menuItems.map((menuItem) => (
              <Tip
                key={menuItem.id}
                content={
                  menuItem.disabledReason ??
                  `${menuItem.commandId}${menuItem.mcp ? ` · ${menuItem.mcp}` : ''}`
                }
              >
                <Button
                  variant="row"
                  size="sm"
                  type="button"
                  disabled={!menuItem.enabled}
                  onClick={() => runCommandById(menuItem.commandId)}
                  className={`flex w-full items-baseline justify-between gap-2 text-start text-sm ${menuItem.enabled ? '' : 'opacity-50'}`}
                >
                  <span>{menuItem.label}</span>
                  <span className="text-xs text-muted-foreground">
                    {menuItem.disabledReason ?? menuItem.section}
                  </span>
                </Button>
              </Tip>
            ))}
          </div>
        );
      })}
      {items.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t('video.menus.empty')}</p>
      ) : null}
    </section>
  );
}
