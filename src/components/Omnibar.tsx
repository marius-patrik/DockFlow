import { cn } from 'cn';
import {
  isValidElement,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { CornerDownLeft, GripVertical, Search, Send, Sparkles } from '@/components/AnimatedIcon';
import { Tip } from '@/components/Tip';
import { Kbd, KbdGroup } from '@/components/ui/kbd';
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar';
import { bindingLabel, useKeybindingsVersion } from '@/lib/keybindings';
import { openPanel } from '@/lib/layout';
import {
  getActiveOmnibarContribution,
  type OmnibarSuggestion,
  openGlobalPalette,
  registerOmnibarFocusHandler,
  setOmnibarGlobalMode,
  useActiveOmnibarContribution,
  useOmnibarMode,
} from '@/lib/omnibar';
import { useSetting } from '@/lib/settings';
import { isShellElementPlaced, type ShellRegionId } from '@/lib/shell-layout';
import { useAppStore } from '@/store/app-store';

/**
 * The omnibar in its placements (header/titlebar, statusbar, activity
 * bar, floating, hidden), chosen by `general.omnibarLocation` / shell
 * layout. 'activity-bar' renders inside the pinned-apps surface
 * (horizontal bar = search field in the taskbar row, vertical bar =
 * search button, sidebar list = field above the pinned apps); it
 * replaced the old 'sidebar' location.
 *
 * The bar is driven by the active panel's omnibar contribution
 * (lib/omnibar.ts): placeholder, mode chip, value, suggestions, submit.
 * With no contribution — or after switching via the mode chip — it shows
 * global mode, which opens the command palette exactly as before (Cmd+K
 * also opens the palette explicitly; Escape returns to the panel input).
 */

type OmnibarVariant = 'header' | 'statusbar' | 'activity-bar' | 'floating';

function usePaletteBinding(): string {
  useKeybindingsVersion();
  return bindingLabel('palette.open');
}

function SuggestionIcon({ icon }: { icon: OmnibarSuggestion['icon'] }) {
  if (!icon) return null;
  if (isValidElement(icon)) {
    return <span className="flex shrink-0 items-center">{icon as ReactNode}</span>;
  }
  const Icon = icon as React.ComponentType<{ size?: number; className?: string }>;
  return <Icon size={14} className="shrink-0 text-muted-foreground" />;
}

function OmnibarBar({ variant }: { variant: OmnibarVariant }) {
  const pinnedPlacement = useSetting<string>('general.pinnedPlacement');
  const { t } = useTranslation();
  const binding = usePaletteBinding();
  const active = useActiveOmnibarContribution();
  const { mode, globalOverride } = useOmnibarMode();
  const contribution = mode === 'panel' ? active?.contribution : undefined;

  const [internalValue, setInternalValue] = useState('');
  const [focused, setFocused] = useState(false);
  const [suggestions, setSuggestions] = useState<OmnibarSuggestion[]>([]);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(-1);
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const globalButtonRef = useRef<HTMLButtonElement | null>(null);
  const fetchSeq = useRef(0);
  // After a clearOnSubmit send/select, don't immediately reopen the
  // dropdown with empty-query suggestions; next keystroke re-arms it.
  const suppressSuggestionsRef = useRef(false);
  const listboxId = useRef(`omnibar-${Math.random().toString(36).slice(2, 8)}`).current;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const hasContributionRef = useRef(Boolean(active));
  hasContributionRef.current = Boolean(active);

  const value = contribution?.value ?? internalValue;
  const registrationKey = active?.registrationKey ?? null;
  const activePanelId = active?.activePanelId ?? null;

  // Seed/reset the uncontrolled value when the driving panel changes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset keyed by panel/registration only
  useEffect(() => {
    setInternalValue(active?.contribution.defaultValue ?? '');
    setSuggestions([]);
    setDropdownOpen(false);
    setHighlighted(-1);
  }, [registrationKey, activePanelId]);

  // Focus handler for mod+l (omnibar.focus): from global mode, first switch
  // back to the panel contribution, then focus its input.
  useEffect(
    () =>
      registerOmnibarFocusHandler(() => {
        if (modeRef.current === 'global' && hasContributionRef.current) {
          setOmnibarGlobalMode(false);
          requestAnimationFrame(() => {
            inputRef.current?.focus();
            inputRef.current?.select();
          });
          return;
        }
        const target = inputRef.current ?? globalButtonRef.current;
        target?.focus();
        if (inputRef.current) inputRef.current.select();
      }),
    [],
  );

  // Suggestions: debounced, race-safe (stale responses dropped by sequence).
  const hasSuggestions = Boolean(contribution?.suggestions);
  const debounceMs = contribution?.suggestionsDebounceMs ?? 150;
  // biome-ignore lint/correctness/useExhaustiveDependencies: registrationKey refetches when the driving panel changes
  useEffect(() => {
    if (!focused || mode !== 'panel' || !hasSuggestions || suppressSuggestionsRef.current) {
      setDropdownOpen(false);
      return;
    }
    const seq = ++fetchSeq.current;
    const timer = setTimeout(() => {
      const fresh = getActiveOmnibarContribution()?.contribution;
      if (!fresh?.suggestions) return;
      Promise.resolve()
        .then(() => fresh.suggestions?.(value))
        .then((results) => {
          if (fetchSeq.current !== seq) return;
          setSuggestions(results ?? []);
          setHighlighted(-1);
          setDropdownOpen(true);
        })
        .catch(() => {
          if (fetchSeq.current !== seq) return;
          setSuggestions([]);
          setDropdownOpen(true);
        });
    }, debounceMs);
    return () => clearTimeout(timer);
  }, [focused, mode, hasSuggestions, value, debounceMs, registrationKey]);

  // Multiline auto-grow (chat), capped so the bar overlays rather than pushes.
  const multiline = Boolean(contribution?.multiline);
  // biome-ignore lint/correctness/useExhaustiveDependencies: value is the auto-grow signal
  useEffect(() => {
    const element = inputRef.current;
    if (!multiline || !(element instanceof HTMLTextAreaElement)) return;
    element.style.height = 'auto';
    element.style.height = `${Math.min(element.scrollHeight, 96)}px`;
  }, [value, multiline]);

  useEffect(() => {
    if (highlighted < 0) return;
    document.getElementById(`${listboxId}-${highlighted}`)?.scrollIntoView({ block: 'nearest' });
  }, [highlighted, listboxId]);

  const setValue = (next: string) => {
    setInternalValue(next);
    getActiveOmnibarContribution()?.contribution.onChange?.(next);
  };

  const finishInteraction = (clear: boolean) => {
    setDropdownOpen(false);
    setHighlighted(-1);
    if (clear) {
      setValue('');
      suppressSuggestionsRef.current = true;
    }
    // Chat/terminal-style bars (clearOnSubmit) keep focus for the next line;
    // search/navigation bars hand focus back to the panel they acted on.
    if (!clear) inputRef.current?.blur();
  };

  const selectSuggestion = (suggestion: OmnibarSuggestion) => {
    if (suggestion.disabled) return;
    const fresh = getActiveOmnibarContribution()?.contribution;
    if (suggestion.onSelect) suggestion.onSelect();
    else if (fresh?.onSelectSuggestion) fresh.onSelectSuggestion(suggestion);
    else setValue(suggestion.value ?? suggestion.label);
    finishInteraction(Boolean(fresh?.clearOnSubmit));
  };

  const submit = () => {
    const fresh = getActiveOmnibarContribution()?.contribution;
    if (!fresh?.onSubmit) return;
    void fresh.onSubmit(value);
    finishInteraction(Boolean(fresh.clearOnSubmit));
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const fresh = getActiveOmnibarContribution()?.contribution;
    if (fresh?.keyboard?.onKeyDown?.(event)) return;
    if (event.key === 'ArrowDown' && hasSuggestions) {
      event.preventDefault();
      setDropdownOpen(true);
      setHighlighted((current) =>
        suggestions.length === 0 ? -1 : (current + 1) % suggestions.length,
      );
    } else if (event.key === 'ArrowUp' && hasSuggestions) {
      event.preventDefault();
      setDropdownOpen(true);
      setHighlighted((current) =>
        suggestions.length === 0 ? -1 : current <= 0 ? suggestions.length - 1 : current - 1,
      );
    } else if (event.key === 'Enter' && !(multiline && event.shiftKey)) {
      event.preventDefault();
      const suggestion = dropdownOpen ? suggestions[highlighted] : undefined;
      if (suggestion) selectSuggestion(suggestion);
      else submit();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (dropdownOpen) {
        setDropdownOpen(false);
        setHighlighted(-1);
      } else if (globalOverride) {
        setOmnibarGlobalMode(false);
      } else {
        inputRef.current?.blur();
      }
    } else if (event.key === 'Tab') {
      setDropdownOpen(false);
    }
  };

  // Pill geometry, one token: the mode chip is inset exactly
  // --shell-spacing from the bar on every side (bar padding-inline is
  // spacing minus the 1px border, chip height is bar height minus
  // 2x spacing, flex gap is spacing), and bar + chip are both fully
  // rounded so their radii differ by exactly that inset (concentric).
  // No h-6/h-7 utility on the chip: the chrome-bar button sizing rule
  // forces those to the full element height, which zeroed the chip's
  // vertical inset while its side inset stayed ~6px.
  // The painted pill is an inner span: the 24px target-size floor on
  // every button would otherwise floor the chip itself at 24px in a
  // 25px bar (0.5px vertical inset vs 4px sides — the screenshot bug).
  // Button keeps the 24px hit area; the span paints at bar height
  // minus 2x spacing, centred, so the visual inset is spacing on
  // every side.
  const chipClass =
    'group flex shrink-0 items-center rounded-full px-0 text-xs font-medium text-accent-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/50';
  const chipPillClass = cn(
    'flex h-[calc(var(--chrome-element-height)-2*var(--shell-spacing))] items-center gap-[var(--shell-spacing)] rounded-(--omnibar-chip-radius,999px) bg-(--omnibar-chip-background,var(--accent)) px-[var(--shell-spacing)] transition-colors group-hover:bg-accent/70',
    variant === 'floating' && 'h-[var(--chrome-element-height)]',
  );
  const badgeClass = cn(
    'h-[calc(var(--chrome-element-height)-2*var(--shell-spacing))] min-w-[calc(var(--chrome-element-height)-2*var(--shell-spacing))] rounded-full px-[var(--shell-spacing)]',
    variant === 'floating' &&
      'h-[var(--chrome-element-height)] min-w-[var(--chrome-element-height)]',
  );
  const barClass = cn(
    'relative flex min-w-0 items-center gap-[var(--shell-spacing)] rounded-(--omnibar-radius,999px) border border-(--omnibar-border,var(--border)) bg-(--omnibar-background,var(--background)) px-[calc(var(--shell-spacing)-1px)] text-foreground shadow-none transition-colors focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30',
    // Basis widths are the non-growing size; grow/shrink/basis-auto lets
    // the shell element's flex settings (wrapper + inner flex-1 in
    // ShellLayout) actually stretch or compress the bar in any region.
    // The old fixed w-72/max-w-[45vw] (statusbar) and max-w-md cap
    // (header) silently overrode flexGrow.
    variant === 'header' &&
      'h-[var(--chrome-element-height)] w-96 max-w-full grow shrink basis-auto',
    variant === 'statusbar' &&
      'h-[var(--chrome-element-height)] w-72 max-w-full grow shrink basis-auto',
    variant === 'activity-bar' && 'h-[var(--chrome-element-height)] w-full',
    variant === 'floating' &&
      'h-[calc(var(--chrome-element-height)+2*var(--shell-spacing))] min-w-0 flex-1 border-0 bg-transparent px-[var(--shell-spacing)] focus-within:ring-0',
    multiline && 'h-auto items-end py-[calc(var(--shell-spacing)-1px)]',
    // No mt/mb offset: a margin inside the centred wrapper made the
    // pill's top/bottom margins unequal by exactly that margin.
    multiline && variant === 'header' && 'self-start',
    multiline && variant === 'statusbar' && 'self-end',
    multiline && 'rounded-[calc(var(--chrome-element-height)/2)]',
  );

  if (mode === 'global' || !contribution) {
    const canReturn = Boolean(active);
    return (
      <div className={barClass}>
        <Tip
          content={
            canReturn
              ? t('omnibar.backToPanel', { defaultValue: 'Back to panel input' })
              : t('omnibar.global', { defaultValue: 'Global' })
          }
        >
          <button
            type="button"
            className={chipClass}
            aria-label={
              canReturn
                ? t('omnibar.backToPanel', { defaultValue: 'Back to panel input' })
                : t('omnibar.global', { defaultValue: 'Global' })
            }
            onClick={() => canReturn && setOmnibarGlobalMode(false)}
          >
            <span className={chipPillClass}>
              <Search size={12} />
              <span className="max-w-24 truncate">
                {t('omnibar.global', { defaultValue: 'Global' })}
              </span>
            </span>
          </button>
        </Tip>
        <button
          ref={globalButtonRef}
          type="button"
          className="flex min-w-0 flex-1 items-center gap-[var(--shell-spacing)] text-left text-muted-foreground"
          onClick={openGlobalPalette}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && canReturn) {
              event.preventDefault();
              setOmnibarGlobalMode(false);
            }
          }}
        >
          <span
            className={cn(
              'min-w-0 flex-1 truncate',
              variant === 'floating' ? 'text-sm' : 'text-xs',
            )}
          >
            {t('search')}
          </span>
          <KbdGroup className="shrink-0">
            <Kbd className={badgeClass}>{binding}</Kbd>
          </KbdGroup>
        </button>
      </div>
    );
  }

  const ModeIcon = contribution.icon ?? Search;
  const showSubmit = Boolean(contribution.onSubmit) && (value.length > 0 || multiline);
  const SubmitIcon = multiline ? Send : CornerDownLeft;
  const showDropdown =
    dropdownOpen &&
    focused &&
    (suggestions.length > 0 ||
      (value.trim().length > 0 && Boolean(contribution.emptySuggestionsLabel)));
  let lastGroup: string | undefined;

  const inputProps = {
    value,
    placeholder: contribution.placeholder,
    disabled: contribution.disabled,
    'aria-label': contribution.placeholder,
    'aria-expanded': dropdownOpen,
    'aria-controls': listboxId,
    'aria-activedescendant': highlighted >= 0 ? `${listboxId}-${highlighted}` : undefined,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      suppressSuggestionsRef.current = false;
      setValue(event.target.value);
    },
    onKeyDown,
    onFocus: () => {
      setFocused(true);
      if (contribution.selectOnFocus) inputRef.current?.select();
    },
    onBlur: () => {
      setFocused(false);
      setDropdownOpen(false);
    },
    className:
      'w-full min-w-0 flex-1 bg-transparent text-xs outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50',
  };

  return (
    <div className={cn(barClass, showDropdown && 'z-50')}>
      <Tip
        content={t('omnibar.switchToGlobal', { defaultValue: 'Switch to global search' })}
        shortcut={binding}
      >
        <button
          type="button"
          className={chipClass}
          aria-label={t('omnibar.switchToGlobal', { defaultValue: 'Switch to global search' })}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setOmnibarGlobalMode(true)}
        >
          <span className={chipPillClass}>
            <ModeIcon size={12} />
            <span className="max-w-24 truncate">{contribution.modeLabel}</span>
          </span>
        </button>
      </Tip>
      {multiline ? (
        <textarea
          {...inputProps}
          ref={(element) => {
            inputRef.current = element;
          }}
          rows={1}
          className={cn(
            inputProps.className,
            'max-h-24 resize-none overflow-y-auto py-0.5 text-sm',
          )}
        />
      ) : (
        <input
          {...inputProps}
          ref={(element) => {
            inputRef.current = element;
          }}
          type={contribution.inputType ?? 'text'}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
        />
      )}
      {showSubmit ? (
        <Tip content={contribution.submitLabel ?? t('omnibar.open', { defaultValue: 'Open' })}>
          <button
            type="button"
            aria-label={contribution.submitLabel ?? t('omnibar.open', { defaultValue: 'Open' })}
            className="group flex shrink-0 items-center justify-center rounded-full px-0 text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-40"
            disabled={contribution.disabled || (multiline && !value.trim())}
            onMouseDown={(event) => event.preventDefault()}
            onClick={submit}
          >
            <span className="flex size-[calc(var(--chrome-element-height)-2*var(--shell-spacing))] items-center justify-center rounded-full transition-colors group-hover:bg-accent group-hover:text-accent-foreground">
              <SubmitIcon size={13} />
            </span>
          </button>
        </Tip>
      ) : (
        <KbdGroup className="shrink-0">
          <Kbd className={badgeClass}>{binding}</Kbd>
        </KbdGroup>
      )}
      {showDropdown ? (
        <div
          id={listboxId}
          role="listbox"
          aria-label={contribution.modeLabel}
          className={cn(
            'absolute left-0 z-50 max-h-80 overflow-y-auto rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-lg',
            variant === 'statusbar' ||
              (variant === 'activity-bar' && pinnedPlacement === 'activity-bar-bottom')
              ? 'bottom-full mb-1'
              : 'top-full mt-1',
            'w-full min-w-72 max-w-[90vw]',
          )}
        >
          {suggestions.length === 0 ? (
            <p className="px-2 py-3 text-center text-xs text-muted-foreground">
              {contribution.emptySuggestionsLabel ??
                t('omnibar.noSuggestions', { defaultValue: 'No suggestions' })}
            </p>
          ) : (
            suggestions.map((suggestion, index) => {
              const groupHeading =
                suggestion.group && suggestion.group !== lastGroup ? suggestion.group : null;
              lastGroup = suggestion.group;
              return (
                <div key={suggestion.id}>
                  {groupHeading ? (
                    <p className="px-2 pt-1.5 pb-0.5 text-[11px] font-medium text-muted-foreground">
                      {groupHeading}
                    </p>
                  ) : null}
                  <button
                    id={`${listboxId}-${index}`}
                    type="button"
                    role="option"
                    aria-selected={index === highlighted}
                    data-highlight-active={index === highlighted || undefined}
                    disabled={suggestion.disabled}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors disabled:opacity-40',
                      index === highlighted
                        ? 'bg-accent text-accent-foreground'
                        : 'hover:bg-accent/60',
                    )}
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() => setHighlighted(index)}
                    onClick={() => selectSuggestion(suggestion)}
                  >
                    <SuggestionIcon icon={suggestion.icon} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{suggestion.label}</span>
                      {suggestion.description ? (
                        <span className="block truncate text-xs text-muted-foreground">
                          {suggestion.description}
                        </span>
                      ) : null}
                    </span>
                  </button>
                </div>
              );
            })
          )}
        </div>
      ) : null}
    </div>
  );
}

export function HeaderOmnibar() {
  const location = useAppStore((state) => state.omnibarLocation);
  if (location !== 'header') return <div className="flex-1" />;
  return <OmnibarBar variant="header" />;
}

export function StatusBarOmnibar() {
  const location = useAppStore((state) => state.omnibarLocation);
  if (location !== 'statusbar') return null;
  return <OmnibarBar variant="statusbar" />;
}

function ActivityBarOmnibarField({ inSidebar = false }: { inSidebar?: boolean }) {
  const { t } = useTranslation();
  const binding = usePaletteBinding();
  const { state } = useSidebar();
  const active = useActiveOmnibarContribution();
  const { mode } = useOmnibarMode();
  if (inSidebar && state === 'collapsed') {
    // Icon-width sidebar: no room for an input, degrade to a button that
    // opens the palette (panel input returns when the sidebar expands).
    const Icon = mode === 'panel' ? (active?.contribution.icon ?? Search) : Search;
    return (
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton
            tooltip={`${mode === 'panel' ? (active?.contribution.placeholder ?? t('search')) : t('search')} (${binding})`}
            onClick={openGlobalPalette}
          >
            <Icon size={16} />
            <span className="flex-1 truncate">{t('search')}</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    );
  }
  return <OmnibarBar variant="activity-bar" />;
}

/**
 * Omnibar inside the pinned-apps surface (general customisation:
 * `general.omnibarLocation: 'activity-bar'`). Horizontal surfaces get
 * the search field (Windows taskbar search); the vertical activity
 * bar gets a search button opening the palette. If the shell layout
 * places an omnibar element explicitly, the layout wins.
 */
export function ActivityBarOmnibar({
  orientation = 'horizontal',
  inSidebar = false,
}: {
  orientation?: 'horizontal' | 'vertical';
  /** Pinned surface is the sidebar list: field spans its width. */
  inSidebar?: boolean;
}) {
  const { t } = useTranslation();
  const binding = usePaletteBinding();
  const location = useAppStore((state) => state.omnibarLocation);
  const omnibarPlaced = useAppStore(
    (state) => state.shellLayoutCustomized && isShellElementPlaced(state.shellLayout, 'omnibar'),
  );
  if (location !== 'activity-bar' || omnibarPlaced) return null;
  if (orientation === 'vertical') {
    return (
      <Tip content={`${t('search')} (${binding})`} side="right">
        <button
          type="button"
          aria-label={t('search')}
          onClick={openGlobalPalette}
          className="flex shrink-0 items-center justify-center rounded-(--radius) text-shell-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
          style={{
            width: 'var(--activitybar-button-size)',
            height: 'var(--activitybar-button-size)',
          }}
        >
          <Search size={20} animateOnHover />
        </button>
      </Tip>
    );
  }
  return (
    <div className={inSidebar ? 'w-full min-w-0' : 'w-56 min-w-0 shrink'}>
      <ActivityBarOmnibarField inSidebar={inSidebar} />
    </div>
  );
}

const FLOATING_POS_KEY = 'dockflow-omnibar-pos';

interface FloatingPos {
  x: number;
  y: number;
}

function loadFloatingPos(): FloatingPos {
  try {
    const raw = localStorage.getItem(FLOATING_POS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FloatingPos>;
      if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
        return { x: parsed.x, y: parsed.y };
      }
    }
  } catch {
    // fall through to default
  }
  return { x: Math.max(16, window.innerWidth / 2 - 160), y: 56 };
}

export function FloatingOmnibar() {
  const location = useAppStore((state) => state.omnibarLocation);
  const omnibarPlaced = useAppStore(
    (state) => state.shellLayoutCustomized && isShellElementPlaced(state.shellLayout, 'omnibar'),
  );
  const [pos, setPos] = useState<FloatingPos>(loadFloatingPos);
  const drag = useRef<{ startX: number; startY: number; origin: FloatingPos } | null>(null);

  if (location !== 'floating' || omnibarPlaced) return null;

  const clamp = (next: FloatingPos): FloatingPos => ({
    x: Math.min(Math.max(0, next.x), Math.max(0, window.innerWidth - 320)),
    y: Math.min(Math.max(0, next.y), Math.max(0, window.innerHeight - 48)),
  });

  return (
    <div
      className="fixed z-40 flex w-80 items-center gap-1 rounded-full border border-border bg-popover py-0.5 pr-2 pl-1 text-popover-foreground shadow-lg"
      style={{ left: pos.x, top: pos.y }}
    >
      <button
        type="button"
        aria-label="Drag omnibar"
        className="flex h-8 w-6 shrink-0 cursor-grab touch-none items-center justify-center rounded-full text-muted-foreground hover:bg-accent active:cursor-grabbing"
        onPointerDown={(event) => {
          drag.current = { startX: event.clientX, startY: event.clientY, origin: pos };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (!drag.current) return;
          setPos(
            clamp({
              x: drag.current.origin.x + (event.clientX - drag.current.startX),
              y: drag.current.origin.y + (event.clientY - drag.current.startY),
            }),
          );
        }}
        onPointerUp={(event) => {
          if (!drag.current) return;
          const next = clamp({
            x: drag.current.origin.x + (event.clientX - drag.current.startX),
            y: drag.current.origin.y + (event.clientY - drag.current.startY),
          });
          drag.current = null;
          setPos(next);
          try {
            localStorage.setItem(FLOATING_POS_KEY, JSON.stringify(next));
          } catch {
            // position just won't persist
          }
        }}
      >
        <GripVertical size={16} />
      </button>
      <OmnibarBar variant="floating" />
    </div>
  );
}

/** Omnibar as a shell-layout element, rendered for whichever region it
 * was placed in (location setting only seeds the initial placement). */
export function ShellOmnibar({ region }: { region: ShellRegionId }) {
  if (region === 'sidebar') return <ActivityBarOmnibarField inSidebar />;
  if (region === 'statusbar') return <OmnibarBar variant="statusbar" />;
  return <OmnibarBar variant="header" />;
}

/**
 * Command centre (general shell element, any profile): centred search box
 * showing the workspace name; click opens quick open / the command
 * palette, sparkle opens Chat. Styled from the omnibar theme vars.
 */
export function CommandCentre() {
  const { t } = useTranslation();
  const binding = usePaletteBinding();
  const activeRepo = useAppStore((state) => state.activeRepo);
  const workspace = activeRepo.fullName ?? activeRepo.label;
  return (
    <div className="flex min-w-0 flex-1 items-center justify-center gap-(--shell-spacing)">
      <Tip
        content={t('commandCentre.search', { defaultValue: 'Search files and commands' })}
        shortcut={binding}
      >
        <button
          type="button"
          onClick={() => openGlobalPalette()}
          aria-label={t('commandCentre.search', { defaultValue: 'Search files and commands' })}
          className="flex h-[calc(var(--chrome-element-height)-2*var(--shell-spacing))] w-full max-w-xl min-w-0 items-center justify-center gap-1.5 rounded-(--omnibar-radius) border border-(--omnibar-border) bg-(--omnibar-background) px-3 text-[13px] text-muted-foreground hover:text-foreground"
        >
          <Search className="size-3.5 shrink-0" />
          <span className="min-w-0 truncate">{workspace}</span>
        </button>
      </Tip>
      <Tip content={t('chat', { defaultValue: 'Chat' })}>
        <button
          type="button"
          onClick={() => openPanel('chat')}
          aria-label={t('chat', { defaultValue: 'Chat' })}
          className="flex size-(--chrome-element-height) shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-accent-foreground"
        >
          <Sparkles className="size-4" />
        </button>
      </Tip>
    </div>
  );
}
