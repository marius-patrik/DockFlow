'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import {
  type Align,
  enterStyle,
  portalContainer,
  type Side,
  themeVars,
  useDismiss,
  useFloating,
  usePresence,
} from './floating';
import { useInteractionReducedMotion } from './ui-interaction-motion';

/* ─────────────────────────────────────────────────────────
 * POPOVER: a small panel that belongs to a button
 *
 *   open     the panel rises off its trigger out of a blur, from
 *            the point on the trigger nearest to it, and flips
 *            or shifts to stay in the window
 *   inside   focus moves to the first field in it (or the panel)
 *   close    Escape returns focus to the trigger; a press
 *            outside just closes; `close()` from inside too
 *
 * For a list of actions use DropdownMenu; this is for content
 * (a short form, a colour picker, details).
 * ───────────────────────────────────────────────────────── */

export interface PopoverProps {
  trigger: React.ReactElement<React.HTMLAttributes<HTMLElement>>;
  /** The content, or a function that gets `close`. */
  children: React.ReactNode | ((api: { close: () => void }) => React.ReactNode);
  side?: Side;
  align?: Align;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Width of the panel in px. */
  width?: number;
  /** Accessible name of the panel. */
  label?: string;
  className?: string;
}

const FOCUSABLE = 'input, textarea, select, button, [href], [tabindex]:not([tabindex="-1"])';

export function Popover({
  trigger,
  children,
  side = 'bottom',
  align = 'center',
  open: controlled,
  onOpenChange,
  width = 280,
  label,
  className = '',
}: PopoverProps) {
  const reduced = useInteractionReducedMotion();
  const anchor = React.useRef<HTMLSpanElement>(null);
  const surface = React.useRef<HTMLDivElement>(null);
  const [own, setOwn] = React.useState(false);
  const open = controlled ?? own;
  const { mounted, shown } = usePresence(open, 180);
  const [portal, setPortal] = React.useState<{
    vars: React.CSSProperties;
    host: HTMLElement;
  } | null>(null);
  const place = useFloating({
    open: mounted && Boolean(portal),
    anchor,
    floating: surface,
    side,
    align,
    offset: 8,
  });
  const id = React.useId();
  const triggerId = React.useId();

  const setOpen = (next: boolean, refocus = false) => {
    if (controlled === undefined) setOwn(next);
    onOpenChange?.(next);
    // By id rather than a ref: this runs from handlers that are created while rendering.
    if (!next && refocus) document.getElementById(trigger.props.id ?? triggerId)?.focus();
  };

  useDismiss(open, (reason) => setOpen(false, reason === 'escape'), [anchor, surface]);

  React.useLayoutEffect(() => {
    if (mounted)
      setPortal({ vars: themeVars(anchor.current), host: portalContainer(anchor.current) });
  }, [mounted]);

  React.useEffect(() => {
    if (!open || !place.ready) return;
    const el = surface.current;
    (el?.querySelector<HTMLElement>(FOCUSABLE) ?? el)?.focus({ preventScroll: true });
  }, [open, place.ready]);

  const close = () => setOpen(false, true);

  return (
    <>
      <span ref={anchor} className="inline-flex">
        {React.cloneElement(trigger, {
          id: trigger.props.id ?? triggerId,
          'aria-haspopup': 'dialog',
          'aria-expanded': open,
          'aria-controls': open ? id : undefined,
          onClick: (e: React.MouseEvent<HTMLElement>) => {
            trigger.props.onClick?.(e);
            setOpen(!open);
          },
        })}
      </span>
      {mounted &&
        portal &&
        createPortal(
          <div
            ref={surface}
            id={id}
            role="dialog"
            data-floating-portal=""
            aria-label={label}
            tabIndex={-1}
            className={`fixed left-0 top-0 z-[55] max-w-[calc(100vw_-_16px)] rounded-[16px] bg-popover p-4 text-[13.5px] text-popover-foreground shadow-[0_0_0_1px_var(--border)] outline-none ${className}`}
            style={{
              ...portal.vars,
              width,
              left: place.x,
              top: place.y,
              transformOrigin: place.origin,
              ...enterStyle(shown, place.side, reduced),
            }}
          >
            {typeof children === 'function' ? children({ close }) : children}
          </div>,
          portal.host,
        )}
    </>
  );
}

export default Popover;
