import {
  Columns2,
  LayoutDashboard,
  Maximize2,
  PictureInPicture2,
  RotateCcw,
  Rows2,
  Save,
  SquareArrowOutUpRight,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { HeaderOmnibar } from '@/components/Omnibar';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Separator } from '@/components/ui/separator';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { toast } from '@/components/ui/toast';
import {
  closeActivePanel,
  floatActivePanel,
  maximizeActivePanel,
  panelTitle,
  pathFromPanelId,
  popoutActivePanel,
  resetLayout,
  saveLayout,
  splitPanel,
} from '@/lib/layout';
import { useAppStore } from '@/store/app-store';

export function AppHeader() {
  const { t } = useTranslation();
  const activePanelId = useAppStore((state) => state.activePanelId);
  const activeFile = pathFromPanelId(activePanelId);
  const activeFileDirty = useAppStore((state) =>
    activeFile ? Boolean(state.dirtyFiles[activeFile]) : false,
  );

  return (
    <motion.header
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex h-10 shrink-0 items-center gap-2 border-b border-border px-2"
    >
      <SidebarTrigger />
      <Separator orientation="vertical" className="h-4" />
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <span className="font-semibold text-foreground">{t('title')}</span>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>
              {activePanelId ? panelTitle(activePanelId) : '—'}
              {activeFile ? <span className="ml-2 text-muted-foreground">{activeFile}</span> : null}
            </BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <HeaderOmnibar />

      {activeFile ? (
        <Button
          size="sm"
          variant={activeFileDirty ? 'default' : 'ghost'}
          disabled={!activeFileDirty}
          className="h-7 gap-1.5 text-xs"
          onClick={() =>
            window.dispatchEvent(
              new CustomEvent('dockflow:save-file', { detail: { path: activeFile } }),
            )
          }
        >
          <Save className="size-3.5" />
          Save
          {activeFileDirty ? <span className="size-1.5 rounded-full bg-current" /> : null}
        </Button>
      ) : null}

      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="ghost" size="sm" className="h-7 text-xs">
              <LayoutDashboard /> Layout
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuGroup>
            <DropdownMenuLabel>Window management</DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuItem
            onClick={() => {
              if (!splitPanel('right')) {
                toast.add({
                  title: 'Nothing to split',
                  description: 'The active panel is alone in its group.',
                });
              }
            }}
          >
            <Columns2 /> Split right
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => {
              if (!splitPanel('below')) {
                toast.add({
                  title: 'Nothing to split',
                  description: 'The active panel is alone in its group.',
                });
              }
            }}
          >
            <Rows2 /> Split below
          </DropdownMenuItem>
          <DropdownMenuItem onClick={floatActivePanel}>
            <PictureInPicture2 /> Float panel
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={async () => {
              const opened = await popoutActivePanel();
              if (!opened) {
                toast.add({
                  title: 'Popout blocked',
                  description: 'The browser refused to open a new window.',
                });
              }
            }}
          >
            <SquareArrowOutUpRight /> Pop out panel
          </DropdownMenuItem>
          <DropdownMenuItem onClick={maximizeActivePanel}>
            <Maximize2 /> Maximize / restore
          </DropdownMenuItem>
          <DropdownMenuItem onClick={closeActivePanel}>
            <X /> Close panel
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => {
              saveLayout();
              toast.add({ title: 'Layout saved', description: 'Synced to your account.' });
            }}
          >
            <Save /> Save layout
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => {
              resetLayout();
              toast.add({ title: 'Layout reset' });
            }}
          >
            <RotateCcw /> Reset layout
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </motion.header>
  );
}
