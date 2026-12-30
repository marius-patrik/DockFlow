import { cn } from 'cn';
import { CalendarDays } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight } from '../components/AnimatedIcon';
import { Button } from '../components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '../components/ui/popover';
import { calendarGrid } from '../date-time/calendar-grid';
import { formatIsoDate } from '../date-time/format-iso-date';
import { localeFirstDay } from '../date-time/locale-first-day';
import { parseIsoDate } from '../date-time/parse-iso-date';
import { ChevronLeft, ChevronRight } from './AnimatedIcon';
import { Button } from './ui/button';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';

/**
 * Shared date picker (styling rule: no native pickers — the native
 * calendar popup ignores theme, profile and locale). Value is an ISO
 * `YYYY-MM-DD` calendar date or '' for none; the trigger shows it in
 * the active locale, the popover is a keyboard-navigable month grid
 * (arrows move by day/week, PageUp/PageDown by month).
 */
export function DatePicker({
  id,
  value,
  onChange,
  label,
  placeholder,
  required,
  disabled,
  className,
  ariaDescribedBy,
  ariaInvalid,
}: {
  id?: string | undefined;
  value: string;
  onChange: (value: string) => void;
  label?: string | undefined;
  placeholder?: string | undefined;
  required?: boolean | undefined;
  disabled?: boolean | undefined;
  className?: string | undefined;
  ariaDescribedBy?: string | undefined;
  ariaInvalid?: boolean | undefined;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const selected = parseIsoDate(value);
  const todayIso = formatIsoDate(new Date());
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => {
    const base = selected ?? new Date();
    return { year: base.getFullYear(), month: base.getMonth() };
  });
  const gridRef = useRef<HTMLFieldSetElement>(null);

  const firstDay = localeFirstDay(locale);
  const days = calendarGrid(view.year, view.month, firstDay);
  const monthLabel = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(
    new Date(view.year, view.month, 1, 12),
  );
  const weekdayLabels = Array.from({ length: 7 }, (_, index) => {
    // 2026-12-28 is a Monday; offset to the locale's first weekday.
    const date = new Date(2026, 11, 28 + ((firstDay - 1 + index) % 7), 12);
    return new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(date);
  });
  const triggerLabel = selected
    ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(selected)
    : (placeholder ?? t('datePicker.pickDate'));

  const moveView = (months: number) => {
    setView((current) => {
      const date = new Date(current.year, current.month + months, 1, 12);
      return { year: date.getFullYear(), month: date.getMonth() };
    });
  };

  const focusIso = (iso: string) => {
    const date = parseIsoDate(iso);
    if (!date) return;
    setView({ year: date.getFullYear(), month: date.getMonth() });
    requestAnimationFrame(() => {
      gridRef.current?.querySelector<HTMLElement>(`[data-iso="${iso}"]`)?.focus();
    });
  };

  const onGridKeyDown = (event: React.KeyboardEvent) => {
    const target = (event.target as HTMLElement).dataset.iso;
    if (!target) return;
    const date = parseIsoDate(target);
    if (!date) return;
    const offsets: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    if (event.key in offsets) {
      event.preventDefault();
      date.setDate(date.getDate() + (offsets[event.key] ?? 0));
      focusIso(formatIsoDate(date));
    } else if (event.key === 'PageUp' || event.key === 'PageDown') {
      event.preventDefault();
      date.setMonth(date.getMonth() + (event.key === 'PageUp' ? -1 : 1));
      focusIso(formatIsoDate(date));
    }
  };

  const pick = (iso: string) => {
    onChange(iso);
    setOpen(false);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          const base = selected ?? new Date();
          setView({ year: base.getFullYear(), month: base.getMonth() });
        }
      }}
    >
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            size="lg"
            id={id}
            type="button"
            disabled={disabled}
            aria-label={label}
            aria-describedby={ariaDescribedBy}
            aria-invalid={ariaInvalid || undefined}
            className={cn(
              'flex h-9 w-full cursor-pointer items-center gap-2 rounded-md border border-input bg-transparent px-3 text-left text-sm shadow-xs outline-hidden transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-(length:--ring-width) focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20',
              !selected && 'text-muted-foreground',
              className,
            )}
          >
            <CalendarDays className="size-4 shrink-0 opacity-60" aria-hidden />
            <span className="min-w-0 truncate">{triggerLabel}</span>
          </Button>
        }
      />
      <PopoverContent
        className="w-64 p-3"
        align="start"
        aria-label={label ?? t('datePicker.pickDate')}
      >
        <div className="flex items-center justify-between">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7"
            aria-label={t('datePicker.previousMonth')}
            onClick={() => moveView(-1)}
          >
            <ChevronLeft className="size-4" />
          </Button>
          <span className="text-sm font-medium capitalize">{monthLabel}</span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7"
            aria-label={t('datePicker.nextMonth')}
            onClick={() => moveView(1)}
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
        <div className="grid grid-cols-7 gap-0.5" aria-hidden>
          {weekdayLabels.map((weekday) => (
            <span
              key={weekday}
              className="flex h-6 items-center justify-center text-xs font-medium text-muted-foreground capitalize"
            >
              {weekday}
            </span>
          ))}
        </div>
        <fieldset
          ref={gridRef}
          className="m-0 grid min-w-0 grid-cols-7 gap-0.5 border-0 p-0"
          onKeyDown={onGridKeyDown}
        >
          <legend className="sr-only">{monthLabel}</legend>
          {days.map((day) => {
            const isSelected = day.iso === value;
            const isToday = day.iso === todayIso;
            return (
              <Button
                variant="default"
                size="default"
                key={day.iso}
                type="button"
                data-iso={day.iso}
                aria-pressed={isSelected}
                aria-label={new Intl.DateTimeFormat(locale, { dateStyle: 'full' }).format(
                  parseIsoDate(day.iso) ?? new Date(),
                )}
                onClick={() => pick(day.iso)}
                className={cn(
                  'flex h-8 cursor-pointer items-center justify-center rounded-md text-sm tabular-nums outline-hidden transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-(length:--ring-width) focus-visible:ring-ring/50',
                  !day.inMonth && 'text-muted-foreground/50',
                  isToday && !isSelected && 'ring-(length:--border-width) ring-border',
                  isSelected &&
                    'bg-primary font-medium text-primary-foreground hover:bg-primary hover:text-primary-foreground',
                )}
              >
                {day.dayOfMonth}
              </Button>
            );
          })}
        </fieldset>
        <div className="flex items-center justify-between">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 text-xs"
            onClick={() => pick(todayIso)}
          >
            {t('datePicker.today')}
          </Button>
          {!required && value && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 text-xs"
              onClick={() => pick('')}
            >
              {t('datePicker.clear')}
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
