import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { COACH_MARK_IDS, COACH_MARK_STORAGE_KEY } from '@/lib/coach-marks/coach-mark-registry';
import { markCoachMarkSeen } from '@/lib/coach-marks/mark-coach-mark-seen';
import { nextCoachMark } from '@/lib/coach-marks/next-coach-mark';
import { parseSeenCoachMarks } from '@/lib/coach-marks/parse-seen-coach-marks';
import { placeCoachMark } from '@/lib/coach-marks/place-coach-mark';
import { useReducedMotion } from '@/lib/use-reduced-motion';
import { useAppStore } from '@/store/app-store';

const CARD_WIDTH = 320;

interface AnchorRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * First-use coach marks (UX phase 17, .agents/requirements/ux-phase17.md):
 * one at a time over the omnibar, global toolbar, pinned placement
 * and context menus. Anchors are shell-element ids, so profiles
 * restyle/place them as data; a hidden element's mark waits unseen.
 * Dismiss-forever via localStorage; never in zen or layout-edit
 * mode; the highlight ring never takes input.
 */
export function CoachMarks() {
  const { t } = useTranslation();
  const reducedMotion = useReducedMotion();
  const zenMode = useAppStore((state) => state.zenMode);
  const shellEditMode = useAppStore((state) => state.shellEditMode);
  const [seen, setSeen] = useState<string[]>(() =>
    parseSeenCoachMarks(readScopedMirror(COACH_MARK_STORAGE_KEY)),
  );
  const [ready, setReady] = useState(false);
  const [anchorRect, setAnchorRect] = useState<AnchorRect | null>(null);
  const [available, setAvailable] = useState<ReadonlySet<string>>(new Set());
  const [firstRunVisible, setFirstRunVisible] = useState(false);
  const [cardHeight, setCardHeight] = useState(168);
  const cardRef = useRef<HTMLDivElement | null>(null);

  const mark =
    ready && !zenMode && !shellEditMode
      ? nextCoachMark(seen, available, { suppressed: firstRunVisible })
      : null;

  const persist = useCallback((next: string[]) => {
    setSeen(next);
    writeScopedMirror(COACH_MARK_STORAGE_KEY, JSON.stringify(next));
  }, []);

  // Let the shell settle before the first mark appears.
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), 800);
    return () => clearTimeout(timer);
  }, []);

  // Track which anchor elements the current layout actually renders,
  // and where the active one sits. Polling covers profile switches
  // and layout edits without coupling to shell internals.
  useEffect(() => {
    if (seen.length >= COACH_MARK_IDS.length) return;
    const measure = () => {
      setFirstRunVisible(Boolean(document.querySelector('[data-empty-workspace="welcome"]')));
      const present = new Set<string>();
      for (const elementId of ['omnibar', 'toolbar-actions', 'pinned-list']) {
        if (document.querySelector(`[data-shell-element="${elementId}"]`)) {
          present.add(elementId);
        }
      }
      setAvailable((previous) =>
        previous.size === present.size && [...present].every((id) => previous.has(id))
          ? previous
          : present,
      );
    };
    measure();
    const interval = setInterval(measure, 600);
    return () => clearInterval(interval);
  }, [seen.length]);

  useEffect(() => {
    if (!mark?.anchorElementId) {
      setAnchorRect(null);
      return;
    }
    const measure = () => {
      const element = document.querySelector(`[data-shell-element="${mark.anchorElementId}"]`);
      if (!element) {
        setAnchorRect(null);
        return;
      }
      const rect = element.getBoundingClientRect();
      setAnchorRect((previous) =>
        previous &&
        previous.left === rect.left &&
        previous.top === rect.top &&
        previous.width === rect.width &&
        previous.height === rect.height
          ? previous
          : { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
      );
    };
    measure();
    const interval = setInterval(measure, 300);
    window.addEventListener('resize', measure);
    return () => {
      clearInterval(interval);
      window.removeEventListener('resize', measure);
    };
  }, [mark?.anchorElementId]);

  useEffect(() => {
    if (!mark) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') persist(markCoachMarkSeen(seen, mark.id));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mark, seen, persist]);

  if (!mark) return null;
  if (mark.anchorElementId && !anchorRect) return null;

  const placement = placeCoachMark({
    anchor: anchorRect,
    card: { width: CARD_WIDTH, height: cardHeight },
    viewport: { width: window.innerWidth, height: window.innerHeight },
  });
  const isLast = seen.length + 1 >= COACH_MARK_IDS.length;

  return (
    <>
      {anchorRect ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-40 rounded-lg outline-2 outline-ring outline-offset-2"
          style={{
            left: anchorRect.left,
            top: anchorRect.top,
            width: anchorRect.width,
            height: anchorRect.height,
          }}
        />
      ) : null}
      <div
        ref={(node) => {
          cardRef.current = node;
          if (node && node.offsetHeight !== cardHeight) setCardHeight(node.offsetHeight);
        }}
        role="note"
        aria-label={t(mark.titleKey)}
        data-coach-mark={mark.id}
        className={`fixed z-40 rounded-(--popover-radius) border border-border bg-popover p-4 text-popover-foreground shadow-(--popover-shadow) ${
          reducedMotion ? '' : 'transition-opacity duration-(--motion-duration-base)'
        }`}
        style={{ left: placement.left, top: placement.top, width: CARD_WIDTH }}
      >
        <p className="text-sm font-medium">{t(mark.titleKey)}</p>
        <p className="mt-1 text-sm text-muted-foreground">{t(mark.bodyKey)}</p>
        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">
            {t('coachMark.progress', {
              current: seen.length + 1,
              total: COACH_MARK_IDS.length,
            })}
          </span>
          <span className="flex gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => persist(markCoachMarkSeen(seen, ...COACH_MARK_IDS))}
            >
              {t('coachMark.skipTour')}
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => persist(markCoachMarkSeen(seen, mark.id))}
            >
              {isLast ? t('coachMark.gotIt') : t('coachMark.next')}
            </Button>
          </span>
        </div>
      </div>
    </>
  );
}
