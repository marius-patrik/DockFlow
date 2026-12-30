import { useEffect, useState } from 'react';
import { Clock } from '@/components/AnimatedIcon';
import type { ShellElementProps } from './part-01';

export function ClockElement({ region }: ShellElementProps) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <span
      className={`flex items-center gap-(--tab-spacing) text-xs whitespace-nowrap tabular-nums ${
        region === 'sidebar' ? 'px-(--tab-spacing) py-1' : ''
      }`}
    >
      <Clock className="size-3.5 shrink-0" />
      {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
    </span>
  );
}
