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
import { LocationSwitcher } from '@/components/LocationSwitcher';
import { HeaderOmnibar } from '@/components/Omnibar';
import { HeaderSettingsButton } from '@/components/SettingsButton';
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
  popoutActivePanel,
  resetLayout,
  saveLayout,
  splitPanel,
} from '@/lib/layout';

export function AppHeader() {
  return (
    <motion.header
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex h-10 shrink-0 items-center gap-2 border-b border-border px-2"
    >
      <SidebarTrigger />
      <Separator orientation="vertical" className="h-4" />
      <LocationSwitcher />

      <HeaderOmnibar />
      <HeaderSettingsButton />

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
              toast.add({ title: 'Layout reset — workspace empty' });
            }}
          >
            <RotateCcw /> Reset layout (close all)
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </motion.header>
  );
}
