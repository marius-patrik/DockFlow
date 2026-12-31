import { useEffect, useRef, useState } from 'react';

/** Measured extent of an element along one axis (rail overflow menu). */
export function useAxisExtent(axis: 'width' | 'height', enabled: boolean) {
  const ref = useRef<HTMLElement | null>(null);
  const [extent, setExtent] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element || !enabled) return;
    const measure = () => setExtent(axis === 'width' ? element.clientWidth : element.clientHeight);
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    measure();
    return () => observer.disconnect();
  }, [axis, enabled]);
  return { ref, extent };
}
