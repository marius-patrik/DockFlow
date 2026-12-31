import { useSetting } from '@dockflow/lib/settings';
import { type ReactNode, useEffect, useRef } from 'react';

/**
 * Scrollable message column that sticks to the bottom while streaming,
 * unless the user has scrolled up to read history.
 */
export function MessageScroll({
  children,
  stickKey,
}: {
  children: ReactNode;
  /** Changes whenever content grows (message count / streamed length). */
  stickKey: string | number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const stuck = useRef(true);
  const alignment = useSetting<string>('agent.messageAlignment');

  useEffect(() => {
    void [stickKey]; // trigger only: stickKey is the growth signal
    const element = ref.current;
    if (element && stuck.current) element.scrollTop = element.scrollHeight;
  }, [stickKey]);

  useEffect(() => {
    const element = ref.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, []);

  return (
    <div
      ref={ref}
      className="min-h-0 flex-1 overflow-y-auto"
      onScroll={(event) => {
        const element = event.currentTarget;
        stuck.current = element.scrollHeight - element.scrollTop - element.clientHeight < 80;
      }}
    >
      <div
        data-agent-column
        data-agent-messages
        data-agent-alignment={
          alignment === 'full-width' || alignment === 'bubbles' ? alignment : 'bubble'
        }
        className="mx-auto flex w-full flex-col gap-5 px-4 py-4"
      >
        {children}
      </div>
    </div>
  );
}
