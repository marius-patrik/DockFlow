import {
  Columns2,
  LayoutDashboard,
  Maximize2,
  PictureInPicture2,
  RotateCcw,
  Rows2,
  Save,
  Search,
  SquareArrowOutUpRight,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { AuthControls } from '@/components/AuthControls';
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
import { Kbd, KbdGroup } from '@/components/ui/kbd';
import { Separator } from '@/components/ui/separator';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { toast } from '@/components/ui/toast';
import {
  closeActivePanel,
  floatActivePanel,
  maximizeActivePanel,
  panelTitle,
  popoutActivePanel,
  resetLayout,
  retitlePanels,
  saveLayout,
  splitPanel,
} from '@/lib/layout';
import { useAppStore } from '@/store/app-store';

const languages = [
  { code: 'en', label: 'EN' },
  { code: 'cs', label: 'CS' },
  { code: 'sk', label: 'SK' },
] as const;

export function AppHeader({ onOpenPalette }: { onOpenPalette: () => void }) {
  const { t, i18n } = useTranslation();
  const activePanelId = useAppStore((state) => state.activePanelId);
  const selectedFile = useAppStore((state) => state.selectedFile);

  const changeLanguage = async (code: string) => {
    await i18n.changeLanguage(code);
    retitlePanels();
  };

  return (
    <motion.header
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-3"
    >
      <SidebarTrigger />
      <Separator orientation="vertical" className="h-6" />
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <span className="font-semibold text-foreground">{t('title')}</span>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>
              {activePanelId ? panelTitle(activePanelId) : '—'}
              {activePanelId === 'editor' && selectedFile ? (
                <span className="ml-2 text-muted-foreground">{selectedFile}</span>
              ) : null}
            </BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <Button
        variant="outline"
        className="mx-auto w-full max-w-md justify-start gap-2 text-muted-foreground"
        onClick={onOpenPalette}
      >
        <Search className="size-4" />
        <span className="flex-1 truncate text-left">{t('search')}</span>
        <KbdGroup>
          <Kbd>⌘</Kbd>
          <Kbd>K</Kbd>
        </KbdGroup>
      </Button>

      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="ghost" size="sm">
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

      <div className="flex items-center gap-0.5">
        {languages.map((language) => (
          <Button
            key={language.code}
            size="sm"
            variant={i18n.language === language.code ? 'default' : 'ghost'}
            onClick={() => void changeLanguage(language.code)}
          >
            {language.label}
          </Button>
        ))}
      </div>
      <AuthControls />
    </motion.header>
  );
}
