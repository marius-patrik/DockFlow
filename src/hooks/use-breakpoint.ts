import * as React from 'react';
import { type ChromePlan, chromePlan } from '@/lib/responsive/chrome-plan';
import { BREAKPOINT_MIN_WIDTH, resolveBreakpoint } from '@/lib/responsive/resolve-breakpoint';

/**
 * Live chrome plan for the current window width (UX checklist §11).
 * One matchMedia listener per breakpoint edge, so resizing across a
 * threshold re-renders chrome once — no resize-event churn.
 */
export function useChromePlan(): ChromePlan {
  const [width, setWidth] = React.useState(() =>
    typeof window === 'undefined' ? BREAKPOINT_MIN_WIDTH.wide : window.innerWidth,
  );
  React.useEffect(() => {
    const queries = [
      BREAKPOINT_MIN_WIDTH.narrow,
      BREAKPOINT_MIN_WIDTH.standard,
      BREAKPOINT_MIN_WIDTH.wide,
    ].map((min) => window.matchMedia(`(min-width: ${min}px)`));
    const onChange = () => setWidth(window.innerWidth);
    for (const query of queries) query.addEventListener('change', onChange);
    onChange();
    return () => {
      for (const query of queries) query.removeEventListener('change', onChange);
    };
  }, []);
  return chromePlan(resolveBreakpoint(width));
}
