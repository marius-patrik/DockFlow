import { mergeProps } from '@base-ui/react/merge-props';
import { useRender } from '@base-ui/react/use-render';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from 'cn';
import { PanelLeft, PanelRight } from 'lucide-react';
import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useIsMobile } from '@/hooks/use-mobile';
import { computedThemeVar } from '@/lib/computed-theme-var';
import { beginPointerDrag } from '@/lib/drag/begin-pointer-drag';
import { parseThemeVarNumber } from '@/lib/parse-theme-var-number';
import { updateSettingsValues } from '@/lib/update-settings-values';
import { useSetting } from '@/lib/use-setting';

const SIDEBAR_COOKIE_NAME = 'sidebar_state';
const SIDEBAR_COOKIE_MAX_AGE = 60 * 60 * 24 * 7;
const SIDEBAR_WIDTH = '16rem';
const SIDEBAR_WIDTH_MOBILE = '18rem';

type SidebarContextProps = {
  state: 'expanded' | 'collapsed';
  open: boolean;
  setOpen: (open: boolean) => void;
  openMobile: boolean;
  setOpenMobile: (open: boolean) => void;
  isMobile: boolean;
  toggleSidebar: () => void;
};

const SidebarContext = React.createContext<SidebarContextProps | null>(null);

function useSidebar() {
  const context = React.useContext(SidebarContext);
  if (!context) {
    throw new Error('useSidebar must be used within a SidebarProvider.');
  }

  return context;
}

function SidebarProvider({
  defaultOpen = true,
  open: openProp,
  onOpenChange: setOpenProp,
  className,
  style,
  children,
  ...props
}: React.ComponentProps<'div'> & {
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const isMobile = useIsMobile();
  const [openMobile, setOpenMobile] = React.useState(false);
  const sidebarWidth = useSetting<number>('appearance.sidebarWidth');
  // Region bounds are theme vars (§B) so profiles pin them as data;
  // stock 180–480px. Read per render: a profile switch re-renders via
  // the settings snapshot, picking up the new bounds with the width.
  const minWidthPx = parseThemeVarNumber(computedThemeVar('--sidebar-min-width'), 180, 120, 400);
  const maxWidthPx = Math.max(
    minWidthPx,
    parseThemeVarNumber(computedThemeVar('--sidebar-max-width'), 480, 240, 960),
  );
  const widthPx =
    typeof sidebarWidth === 'number'
      ? Math.min(maxWidthPx, Math.max(minWidthPx, Math.round(sidebarWidth)))
      : Math.min(maxWidthPx, Math.max(minWidthPx, 256));

  // This is the internal state of the sidebar.
  // We use openProp and setOpenProp for control from outside the component.
  const [_open, _setOpen] = React.useState(defaultOpen);
  const manualOpen = openProp ?? _open;

  // Responsive auto-collapse: below sidebarWidth + a usable main area
  // (780px) the expanded sidebar squeezes the workspace (welcome cards
  // cramped, labels clipped at the window edge), so collapse to the
  // icon rail and give the main card the width.
  // This is an override only — the manual/persisted state is untouched
  // and restored when the window widens again. Toggling while narrow
  // sets a per-episode override (expand/collapse now) without rewriting
  // the manual state; crossing the threshold either way clears it.
  // Below the mobile breakpoint the sheet branch ignores this entirely.
  const narrowThreshold = widthPx + 780;
  const [isNarrow, setIsNarrow] = React.useState(
    () => typeof window !== 'undefined' && window.innerWidth < narrowThreshold,
  );
  React.useEffect(() => {
    const check = () => setIsNarrow(window.innerWidth < narrowThreshold);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, [narrowThreshold]);
  const [narrowOverride, setNarrowOverride] = React.useState<boolean | null>(null);
  const [prevIsNarrow, setPrevIsNarrow] = React.useState(isNarrow);
  if (prevIsNarrow !== isNarrow) {
    // Adjust-state-during-render: clears the override before commit, so
    // widening restores the manual state with no expanded flash.
    setPrevIsNarrow(isNarrow);
    setNarrowOverride(null);
  }
  const open = isNarrow ? (narrowOverride ?? false) : manualOpen;

  const setOpen = React.useCallback(
    (value: boolean | ((value: boolean) => boolean)) => {
      const openState = typeof value === 'function' ? value(open) : value;
      if (isNarrow && !isMobile) {
        setNarrowOverride(openState);
        return;
      }
      setNarrowOverride(null);
      if (setOpenProp) {
        setOpenProp(openState);
      } else {
        _setOpen(openState);
      }

      // This sets the cookie to keep the sidebar state.
      document.cookie = `${SIDEBAR_COOKIE_NAME}=${openState}; path=/; max-age=${SIDEBAR_COOKIE_MAX_AGE}`;
    },
    [setOpenProp, open, isNarrow, isMobile],
  );

  // Helper to toggle the sidebar.
  const toggleSidebar = React.useCallback(() => {
    return isMobile ? setOpenMobile((open) => !open) : setOpen((open) => !open);
  }, [isMobile, setOpen, setOpenMobile]);

  // We add a state so that we can do data-state="expanded" or "collapsed".
  // This makes it easier to style the sidebar with Tailwind classes.
  const state = open ? 'expanded' : 'collapsed';

  const contextValue = React.useMemo<SidebarContextProps>(
    () => ({
      state,
      open,
      setOpen,
      isMobile,
      openMobile,
      setOpenMobile,
      toggleSidebar,
    }),
    [state, open, setOpen, isMobile, openMobile, setOpenMobile, toggleSidebar],
  );

  return (
    <SidebarContext.Provider value={contextValue}>
      <div
        data-slot="sidebar-wrapper"
        style={
          {
            '--sidebar-width': `${widthPx}px`,
            ...style,
          } as React.CSSProperties
        }
        className={cn(
          'group/sidebar-wrapper flex min-h-svh w-full bg-(--shell-background)',
          className,
        )}
        {...props}
      >
        {children}
      </div>
    </SidebarContext.Provider>
  );
}

function Sidebar({
  side = 'left',
  variant = 'sidebar',
  collapsible = 'offcanvas',
  className,
  children,
  dir,
  widthOverride,
  ...props
}: React.ComponentProps<'div'> & {
  side?: 'left' | 'right';
  variant?: 'sidebar' | 'floating' | 'inset' | undefined;
  collapsible?: 'offcanvas' | 'icon' | 'none';
  /** Total width (CSS length) when the sidebar hosts extra sections
   * (the pinned rail) beyond the content column `--sidebar-width`. */
  widthOverride?: string | undefined;
}) {
  const { isMobile, state, openMobile, setOpenMobile } = useSidebar();

  if (collapsible === 'none') {
    return (
      <div
        data-slot="sidebar"
        className={cn(
          'flex h-full w-(--sidebar-width) flex-col bg-(--shell-background) text-(--shell-foreground)',
          className,
        )}
        {...props}
      >
        {children}
      </div>
    );
  }

  if (isMobile) {
    return (
      <Sheet open={openMobile} onOpenChange={setOpenMobile} {...props}>
        <SheetContent
          dir={dir}
          data-sidebar="sidebar"
          data-slot="sidebar"
          data-mobile="true"
          className="w-(--sidebar-width) bg-(--shell-background) p-0 text-(--shell-foreground) [&>button]:hidden"
          style={
            {
              '--sidebar-width': SIDEBAR_WIDTH_MOBILE,
              top: 'var(--shell-sidebar-top, 0px)',
              bottom: 'var(--shell-sidebar-bottom, 0px)',
              height: 'auto',
            } as React.CSSProperties
          }
          side={side}
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Sidebar</SheetTitle>
            <SheetDescription>Displays the mobile sidebar.</SheetDescription>
          </SheetHeader>
          <div className="flex h-full w-full flex-col">{children}</div>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <div
      className="group peer hidden shrink-0 text-(--shell-foreground) md:block"
      data-state={state}
      data-collapsible={state === 'collapsed' ? collapsible : ''}
      data-variant={variant}
      data-side={side}
      data-slot="sidebar"
    >
      {/* This is what handles the sidebar gap on desktop */}
      <div
        data-slot="sidebar-gap"
        style={widthOverride ? { width: widthOverride } : undefined}
        className={cn(
          'relative w-(--sidebar-width) shrink-0 bg-transparent transition-[width] duration-(--motion-duration-sidebar) ease-(--motion-ease-standard)',
          'group-data-[collapsible=offcanvas]:w-0',
          'group-data-[side=right]:rotate-180',
          variant === 'floating' || variant === 'inset'
            ? 'group-data-[collapsible=icon]:w-[calc(var(--sidebar-width-icon)+(--spacing(4)))]'
            : 'group-data-[collapsible=icon]:w-(--sidebar-width-icon)',
        )}
      />
      <div
        data-slot="sidebar-container"
        data-side={side}
        className={cn(
          'fixed inset-y-0 z-10 hidden h-svh w-(--sidebar-width) transition-[left,right,width] duration-(--motion-duration-sidebar) ease-(--motion-ease-standard) data-[side=left]:left-0 data-[side=left]:group-data-[collapsible=offcanvas]:left-[calc(var(--sidebar-width)*-1)] data-[side=right]:right-0 data-[side=right]:group-data-[collapsible=offcanvas]:right-[calc(var(--sidebar-width)*-1)] md:flex',
          // Adjust the padding for floating and inset variants.
          variant === 'floating' || variant === 'inset'
            ? 'p-2 group-data-[collapsible=icon]:w-[calc(var(--sidebar-width-icon)+(--spacing(4))+2px)]'
            : 'group-data-[collapsible=icon]:w-(--sidebar-width-icon)',
          className,
        )}
        {...props}
        style={{ ...props.style, ...(widthOverride ? { width: widthOverride } : {}) }}
      >
        <div
          data-sidebar="sidebar"
          data-slot="sidebar-inner"
          className="flex size-full flex-col bg-(--shell-background) text-(--shell-foreground)"
        >
          {children}
        </div>
      </div>
    </div>
  );
}

function SidebarRail({ className, ...props }: React.ComponentProps<'button'>) {
  const { toggleSidebar, state } = useSidebar();
  const sidebarWidth = useSetting<number>('appearance.sidebarWidth');
  const dragRef = React.useRef<{ startX: number; startWidth: number; moved: boolean } | null>(null);

  return (
    <Button
      variant="plain"
      size="none"
      data-sidebar="rail"
      data-slot="sidebar-rail"
      aria-label="Toggle Sidebar"
      tabIndex={-1}
      onClick={() => {
        if (!dragRef.current?.moved) toggleSidebar();
        dragRef.current = null;
      }}
      onDoubleClick={() => updateSettingsValues({ 'appearance.sidebarWidth': 256 })}
      onPointerDown={(event) => {
        if (state !== 'expanded' || event.button !== 0) return;
        const handle = event.currentTarget;
        const wrapper = handle.closest<HTMLElement>('[data-slot="sidebar-wrapper"]');
        const side = handle.closest('[data-side]')?.getAttribute('data-side');
        const startX = event.clientX;
        const startWidth = typeof sidebarWidth === 'number' ? sidebarWidth : 256;
        const widthAt = (clientX: number) =>
          Math.min(
            480,
            Math.max(
              180,
              Math.round(startWidth + (clientX - startX) * (side === 'right' ? -1 : 1)),
            ),
          );
        dragRef.current = { startX, startWidth, moved: false };
        // Per frame: write the CSS var only. Settings apply (theme
        // resolve + persist + notify) once, on release.
        beginPointerDrag(handle, event.pointerId, {
          onMove: (clientX) => {
            if (Math.abs(clientX - startX) > 3 && dragRef.current) dragRef.current.moved = true;
            if (dragRef.current?.moved) {
              wrapper?.style.setProperty('--sidebar-width', `${widthAt(clientX)}px`);
            }
          },
          onEnd: (clientX) => {
            if (dragRef.current?.moved) {
              updateSettingsValues({ 'appearance.sidebarWidth': widthAt(clientX) });
            }
            wrapper?.style.removeProperty('--sidebar-width');
            // Keep `moved` until click fires so a drag does not toggle.
            setTimeout(() => {
              dragRef.current = null;
            }, 0);
          },
          onCancel: () => {
            wrapper?.style.removeProperty('--sidebar-width');
            dragRef.current = null;
          },
        });
      }}
      className={cn(
        // after:-translate-x-1/2 centres the 2px hover line on the rail
        // edge (start-1/2 alone put it at 8..10px of the 16px rail).
        'absolute inset-y-0 z-20 hidden w-4 transition-colors ease-(--motion-ease-standard) group-data-[side=left]:-right-4 group-data-[side=right]:left-0 after:absolute after:inset-y-0 after:start-1/2 after:w-0.5 after:-translate-x-1/2 hover:after:bg-(--shell-accent) sm:flex ltr:-translate-x-1/2 rtl:-translate-x-1/2',
        'in-data-[side=left]:cursor-w-resize in-data-[side=right]:cursor-e-resize',
        '[[data-side=left][data-state=collapsed]_&]:cursor-e-resize [[data-side=right][data-state=collapsed]_&]:cursor-w-resize',
        'group-data-[collapsible=offcanvas]:translate-x-0 group-data-[collapsible=offcanvas]:after:left-full hover:group-data-[collapsible=offcanvas]:bg-(--shell-background)',
        '[[data-side=left][data-collapsible=offcanvas]_&]:-right-2',
        '[[data-side=right][data-collapsible=offcanvas]_&]:-left-2',
        className,
      )}
      {...props}
    />
  );
}

function SidebarInset({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="sidebar-inset"
      className={cn('relative flex w-full min-w-0 flex-1 flex-col bg-transparent', className)}
      {...props}
    />
  );
}

function SidebarGroup({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="sidebar-group"
      data-sidebar="group"
      className={cn('relative flex w-full min-w-0 flex-col p-2', className)}
      {...props}
    />
  );
}

function SidebarGroupContent({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="sidebar-group-content"
      data-sidebar="group-content"
      className={cn('w-full text-sm', className)}
      {...props}
    />
  );
}

function SidebarMenu({ className, ...props }: React.ComponentProps<'ul'>) {
  return (
    <ul
      data-slot="sidebar-menu"
      data-sidebar="menu"
      className={cn('flex w-full min-w-0 flex-col gap-0', className)}
      {...props}
    />
  );
}

function SidebarMenuItem({ className, ...props }: React.ComponentProps<'li'>) {
  return (
    <li
      data-slot="sidebar-menu-item"
      data-sidebar="menu-item"
      className={cn('group/menu-item relative', className)}
      {...props}
    />
  );
}

// Collapsed (icon) rows are exactly size-8 with p-0: index.css centres the
// first child (icon/avatar) and hides the rest, so centering does not depend
// on the icon being exactly 16px inside p-2 (the old shadcn model, which
// also let gap+label overflow-clip invisibly). See the collapsed-centering
// block in index.css for the full rail geometry.
const sidebarMenuButtonVariants = cva(
  'peer/menu-button group/menu-button flex w-full items-center gap-2 overflow-hidden rounded-(--panel-menu-row-radius) p-2 text-start text-sm ring-sidebar-ring outline-hidden transition-[width,height,padding] duration-(--motion-duration-fast) group-has-data-[sidebar=menu-action]/menu-item:pe-8 group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:gap-0 group-data-[collapsible=icon]:p-0! hover:bg-(--list-inactive-selection-background) hover:text-(--highlight-foreground) focus-visible:ring-(length:--ring-width) active:bg-(--highlight-fill) active:text-(--highlight-foreground) disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 data-open:hover:bg-(--list-inactive-selection-background) data-open:hover:text-(--highlight-foreground) data-active:bg-(--highlight-fill) data-active:font-medium data-active:text-(--highlight-foreground) [&_svg]:size-4 [&_svg]:shrink-0 [&>span:last-child]:truncate',
  {
    variants: {
      variant: {
        default:
          'hover:bg-(--list-inactive-selection-background) hover:text-(--highlight-foreground)',
        outline:
          'bg-background shadow-[0_0_0_1px_var(--sidebar-border)] hover:bg-(--list-inactive-selection-background) hover:text-(--highlight-foreground) hover:shadow-[0_0_0_1px_var(--sidebar-accent)]',
      },
      size: {
        default: 'h-8 text-sm',
        sm: 'h-7 text-xs',
        lg: 'h-12 text-sm group-data-[collapsible=icon]:p-0!',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

function SidebarMenuButton({
  render,
  isActive = false,
  variant = 'default',
  size = 'default',
  tooltip,
  className,
  ...props
}: useRender.ComponentProps<'button'> &
  React.ComponentProps<'button'> & {
    isActive?: boolean;
    tooltip?: string | React.ComponentProps<typeof TooltipContent>;
  } & VariantProps<typeof sidebarMenuButtonVariants>) {
  const { isMobile, state } = useSidebar();
  const tooltipsEnabled = useSetting<boolean>('appearance.tooltipsEnabled');
  const comp = useRender({
    defaultTagName: 'button',
    props: mergeProps<'button'>(
      {
        className: cn(sidebarMenuButtonVariants({ variant, size }), className),
      },
      props,
    ),
    render: !tooltip ? render : <TooltipTrigger render={render} />,
    state: {
      slot: 'sidebar-menu-button',
      sidebar: 'menu-button',
      size,
      active: isActive,
    },
  });

  if (!tooltip) {
    return comp;
  }

  if (typeof tooltip === 'string') {
    tooltip = {
      children: tooltip,
    };
  }

  return (
    <Tooltip>
      {comp}
      <TooltipContent
        side="right"
        align="center"
        hidden={state !== 'collapsed' || isMobile || tooltipsEnabled === false}
        {...tooltip}
      />
    </Tooltip>
  );
}

export {
  Sidebar,
  SidebarGroup,
  SidebarGroupContent,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  useSidebar,
};
