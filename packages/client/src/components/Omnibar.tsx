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
import {
  ChevronRight,
  CornerDownLeft,
  GripVertical,
  Search,
  Send,
  Sparkles,
} from '@/components/AnimatedIcon';
import { FormErrorSummary, RequiredMark } from '@/components/FormErrorSummary';
import { LocationSwitcher } from '@/components/LocationSwitcher';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { Kbd, KbdGroup } from '@/components/ui/kbd';
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar';
import { useChromePlan } from '@/hooks/use-breakpoint';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { beginPointerDrag } from '@/lib/drag/begin-pointer-drag';
import { firstFormErrorFieldId } from '@/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@/lib/form-errors/validate-required-text';
import { bindingLabel, useKeybindingsVersion } from '@/lib/keybindings';
import { openPanel, panelTitle } from '@/lib/layout';
import type { PanelId } from '@/lib/layout/panel-ids';
import { resolveLocationCrumbs } from '@/lib/location/resolve-location-crumbs';
import {
  getActiveOmnibarContribution,
  type OmnibarSuggestion,
  openGlobalPalette,
  registerOmnibarFocusHandler,
  setOmnibarGlobalMode,
  useActiveOmnibarContribution,
  useOmnibarMode,
} from '@/lib/omnibar';
import { parseThemeVarNumber } from '@/lib/parse-theme-var-number';
import { useSetting } from '@/lib/settings';
import {
  isShellElementPlaced,
  isShellElementVisible,
  type ShellRegionId,
} from '@/lib/shell-layout';
import { computedThemeVar } from '@/lib/theme';
import { activeFilePathFromPanelId, useAppStore } from '@/store/app-store';

/**
 * The omnibar in its placements (header/titlebar, statusbar, activity
 * bar, floating, hidden), chosen by `general.omnibarLocation` / shell
 * layout. 'activity-bar' renders inside the pinned-apps surface
 * (horizontal bar = search field in the taskbar row, vertical bar =
 * search button, sidebar list = field above the pinned apps); it
 * replaced the old 'sidebar' location.
 *
 * The bar is driven by the active panel's omnibar contribution
 * (lib/omnibar.ts): placeholder, value, suggestions, submit. No scope
 * pill: the navigator select configures the context (panel vs Workspace).
 * In Workspace context — or with no contribution — it shows global mode,
 * which opens the command palette (Cmd+K too; Escape returns to the
 * panel input).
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
  return <Icon className="size-3.5 shrink-0 text-muted-foreground" />;
}

function OmnibarBar({
  variant,
  controlSize,
}: {
  variant: OmnibarVariant;
  /** Activity-bar control size shared with the apps button (one
   *  definition in the pinned-apps surface); the search field takes
   *  exactly this height so apps/search are symmetrical. */
  controlSize?: string | undefined;
}) {
  const pinnedPlacement = useSetting<string>('general.pinnedPlacement');
  const chromePlan = useChromePlan();
  // Usable minimum per breakpoint (UX §11): the theme var wins when a
  // profile/user sets one; otherwise the chrome plan's minimum holds,
  // capped to a viewport share so compact windows never clip controls.
  const themeOmnibarMin = parseThemeVarNumber(computedThemeVar('--omnibar-min-width'), 0, 0, 960);
  const omnibarMinWidth =
    variant === 'header' || variant === 'statusbar'
      ? `min(${themeOmnibarMin > 0 ? themeOmnibarMin : chromePlan.omnibarMinWidthPx}px, 45vw)`
      : undefined;
  // Location selector + chevron are part of the omnibar by default
  // (2026-12-29); general.omnibarLocationSelector hides the
  // segment, and placing the location-switcher element separately
  // replaces it (no duplicates).
  const showLocationSelector = useSetting<boolean>('general.omnibarLocationSelector') !== false;
  const locationPlacedSeparately = useAppStore((state) =>
    isShellElementVisible(state.shellLayout, 'location-switcher'),
  );
  const locationSegment =
    showLocationSelector && !locationPlacedSeparately && variant !== 'activity-bar' ? (
      <>
        <LocationSwitcher embedded />
        <ChevronRight
          aria-hidden="true"
          className="pointer-events-none size-3.5 shrink-0 text-muted-foreground"
        />
      </>
    ) : null;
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
  const [submitSubmitted, setSubmitSubmitted] = useState(false);
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const globalButtonRef = useRef<HTMLButtonElement | null>(null);
  const fetchSeq = useRef(0);
  // After a clearOnSubmit send/select, don't immediately reopen the
  // dropdown with empty-query suggestions; next keystroke re-arms it.
  const suppressSuggestionsRef = useRef(false);
  const listboxId = useRef(`omnibar-${Math.random().toString(36).slice(2, 8)}`).current;

  const value = contribution?.value ?? internalValue;
  const registrationKey = active?.registrationKey ?? null;
  const activePanelId = active?.activePanelId ?? null;

  // Seed/reset the uncontrolled value when the driving panel changes.
  // Adjusting state during render (React's prop-change pattern) instead of
  // an effect: the reset is keyed by panel/registration, while the seed
  // value itself may change without clobbering what the user typed.
  const seedKey = `${registrationKey ?? ''}:${activePanelId ?? ''}`;
  const [seededFor, setSeededFor] = useState<string | null>(null);
  if (seededFor !== seedKey) {
    setSeededFor(seedKey);
    setInternalValue(active?.contribution.defaultValue ?? '');
    setSubmitSubmitted(false);
    setSuggestions([]);
    setDropdownOpen(false);
    setHighlighted(-1);
  }

  // Focus handler for mod+l (omnibar.focus): focus the bar as configured
  // by the navigator select — panel input in panel context, the global
  // search button in Workspace context (never silently switch context).
  useEffect(
    () =>
      registerOmnibarFocusHandler(() => {
        const target = inputRef.current ?? globalButtonRef.current;
        target?.focus();
        if (inputRef.current) inputRef.current.select();
      }),
    [],
  );

  // Suggestions: debounced, race-safe (stale responses dropped by sequence).
  const hasSuggestions = Boolean(contribution?.suggestions);
  const debounceMs = contribution?.suggestionsDebounceMs ?? 150;
  useEffect(() => {
    void [registrationKey]; // trigger only: registrationKey refetches when the driving panel changes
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

  // Multiline auto-grow (agent), capped so the bar overlays rather than pushes.
  const multiline = Boolean(contribution?.multiline);
  useEffect(() => {
    void [value]; // trigger only: value is the auto-grow signal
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
    // Agent/terminal-style bars (clearOnSubmit) keep focus for the next line;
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

  const inputId = `${listboxId}-input`;
  const submitErrors =
    submitSubmitted && multiline && contribution
      ? validateRequiredText(
          [{ fieldId: inputId, label: contribution.placeholder, value }],
          t('formFieldRequired'),
        )
      : [];
  const submit = () => {
    const fresh = getActiveOmnibarContribution()?.contribution;
    if (!fresh?.onSubmit) return;
    if (fresh.multiline) {
      setSubmitSubmitted(true);
      const first = firstFormErrorFieldId(
        validateRequiredText(
          [{ fieldId: inputId, label: fresh.placeholder, value }],
          t('formFieldRequired'),
        ),
      );
      if (first) {
        inputRef.current?.focus();
        return;
      }
    }
    setSubmitSubmitted(false);
    fireAndForget('submit omnibar contribution', fresh.onSubmit(value));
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

  // No scope pill: context comes from the navigator select, so the bar
  // carries only a plain leading icon at the spacing inset.
  const badgeClass = cn(
    'h-[calc(var(--chrome-element-height)-2*var(--shell-spacing))] min-w-[calc(var(--chrome-element-height)-2*var(--shell-spacing))] rounded-(--omnibar-chip-radius) px-[var(--shell-spacing)]',
    variant === 'floating' &&
      'h-[var(--chrome-element-height)] min-w-[var(--chrome-element-height)]',
  );
  const barClass = cn(
    'relative flex min-w-0 items-center gap-[var(--shell-spacing)] rounded-(--omnibar-radius) border border-(--omnibar-border,var(--border)) bg-(--omnibar-background,var(--background)) px-[calc(var(--shell-spacing)-1px)] hover:bg-(--omnibar-hover-background) text-foreground shadow-none transition-colors focus-within:border-ring focus-within:ring-(length:--ring-width) focus-within:ring-ring/30',
    // Basis widths are the non-growing size; grow/shrink/basis-auto lets
    // the shell element's flex settings (wrapper + inner flex-1 in
    // ShellLayout) actually stretch or compress the bar in any region.
    // The old fixed w-72/max-w-[45vw] (statusbar) and max-w-md cap
    // (header) silently overrode flexGrow.
    variant === 'header' &&
      'h-[var(--chrome-element-height)] w-[var(--omnibar-width-header)] min-w-[var(--omnibar-min-width)] max-w-[var(--omnibar-max-width)] grow shrink basis-auto',
    variant === 'statusbar' &&
      'h-[var(--chrome-element-height)] w-[var(--omnibar-width-statusbar)] min-w-[var(--omnibar-min-width)] max-w-[var(--omnibar-max-width)] grow shrink basis-auto',
    variant === 'activity-bar' && 'w-full',
    variant === 'floating' &&
      'h-[calc(var(--chrome-element-height)+2*var(--shell-spacing))] min-w-0 flex-1 border-0 bg-transparent px-[var(--shell-spacing)] focus-within:ring-0',
    multiline && 'h-auto items-end py-[calc(var(--shell-spacing)-1px)]',
    // No mt/mb offset: a margin inside the centred wrapper made the
    // pill's top/bottom margins unequal by exactly that margin.
    multiline && variant === 'header' && 'self-start',
    multiline && variant === 'statusbar' && 'self-end',
    multiline && 'rounded-(--omnibar-radius)',
  );

  if (mode === 'global' || !contribution) {
    const canReturn = Boolean(active);
    return (
      <div
        className={barClass}
        style={{
          minWidth: omnibarMinWidth,
          height:
            variant === 'activity-bar'
              ? (controlSize ?? 'var(--chrome-element-height)')
              : undefined,
        }}
        data-omnibar-bar={variant}
      >
        {locationSegment}
        <Search className="size-3.5 shrink-0 text-muted-foreground" />
        <Button
          variant="plain"
          size="none"
          ref={globalButtonRef}
          type="button"
          className="flex min-w-0 flex-1 items-center gap-[var(--shell-spacing)] text-start text-muted-foreground"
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
        </Button>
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
    id: inputId,
    value,
    placeholder: contribution.placeholder,
    disabled: contribution.disabled,
    'aria-label': contribution.placeholder,
    'aria-required': multiline || undefined,
    'aria-invalid': submitErrors[0] ? true : undefined,
    'aria-describedby': submitErrors[0] ? `${inputId}-error` : undefined,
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
    <div
      className={cn(barClass, showDropdown && 'z-50')}
      style={{
        minWidth: omnibarMinWidth,
        height:
          variant === 'activity-bar' ? (controlSize ?? 'var(--chrome-element-height)') : undefined,
      }}
      data-omnibar-bar={variant}
    >
      {locationSegment}
      <ModeIcon className="size-3.5 shrink-0 text-muted-foreground" />
      {multiline ? (
        <label htmlFor={inputId} className="sr-only">
          {contribution.placeholder}
          <RequiredMark />
        </label>
      ) : null}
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
          <Button
            variant="plain"
            size="none"
            type="button"
            aria-label={contribution.submitLabel ?? t('omnibar.open', { defaultValue: 'Open' })}
            className="group flex shrink-0 items-center justify-center rounded-(--omnibar-chip-radius) px-0 text-muted-foreground outline-none focus-visible:ring-(length:--ring-width) focus-visible:ring-ring/50 disabled:opacity-40"
            disabled={contribution.disabled}
            onMouseDown={(event) => event.preventDefault()}
            onClick={submit}
          >
            <span className="flex size-[calc(var(--chrome-element-height)-2*var(--shell-spacing))] items-center justify-center rounded-(--omnibar-chip-radius) transition-colors group-hover:bg-accent group-hover:text-accent-foreground">
              <SubmitIcon className="size-3.5" />
            </span>
          </Button>
        </Tip>
      ) : (
        <KbdGroup className="shrink-0">
          <Kbd className={badgeClass}>{binding}</Kbd>
        </KbdGroup>
      )}
      {submitErrors[0] ? (
        <div
          className={cn(
            'absolute start-0 z-50 grid w-full min-w-72 max-w-[90vw] gap-1',
            variant === 'statusbar' ||
              (variant === 'activity-bar' && pinnedPlacement === 'activity-bar-bottom')
              ? 'bottom-full mb-1'
              : 'top-full mt-1',
          )}
        >
          <FormErrorSummary errors={submitErrors} />
          <p id={`${inputId}-error`} className="px-1 text-xs text-destructive">
            {submitErrors[0].message}
          </p>
        </div>
      ) : null}
      {showDropdown ? (
        <div
          id={listboxId}
          role="listbox"
          aria-label={contribution.modeLabel}
          className={cn(
            'absolute start-0 z-50 max-h-80 overflow-y-auto rounded-(--popover-radius) border border-border bg-popover p-1 text-popover-foreground shadow-(--popover-shadow)',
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
                    <p className="px-2 pt-1.5 pb-0.5 text-caption font-medium text-muted-foreground">
                      {groupHeading}
                    </p>
                  ) : null}
                  <Button
                    variant="row"
                    size="none"
                    id={`${listboxId}-${index}`}
                    type="button"
                    role="option"
                    aria-selected={index === highlighted}
                    data-highlight-active={index === highlighted || undefined}
                    disabled={suggestion.disabled}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-(--panel-menu-row-radius) px-2 py-1.5 text-start text-sm transition-colors disabled:opacity-40',
                      index === highlighted ? '' : 'hover:bg-accent/60',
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
                  </Button>
                </div>
              );
            })
          )}
        </div>
      ) : null}
    </div>
  );
}

function ActivityBarOmnibarField({
  inSidebar = false,
  controlSize,
}: {
  inSidebar?: boolean;
  controlSize?: string | undefined;
}) {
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
            <Icon className="size-4" />
            <span className="flex-1 truncate">{t('search')}</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    );
  }
  return <OmnibarBar variant="activity-bar" controlSize={controlSize} />;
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
  controlSize,
  iconSize,
}: {
  orientation?: 'horizontal' | 'vertical';
  /** Pinned surface is the sidebar list: field spans its width. */
  inSidebar?: boolean;
  /** The bar's one control size (same value the apps/pinned buttons
   *  use, compact included) so search and apps are symmetrical. */
  controlSize?: string | undefined;
  iconSize?: number | undefined;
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
        <Button
          variant="ghost"
          size="default"
          type="button"
          aria-label={t('search')}
          onClick={openGlobalPalette}
          className="flex shrink-0 items-center justify-center rounded-(--radius) text-shell-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
          style={{
            width: controlSize ?? 'var(--activitybar-button-size)',
            height: controlSize ?? 'var(--activitybar-button-size)',
          }}
        >
          <Search size={iconSize ?? 20} animateOnHover />
        </Button>
      </Tip>
    );
  }
  return (
    <div className={inSidebar ? 'w-full min-w-0' : 'w-56 min-w-0 shrink'}>
      <ActivityBarOmnibarField inSidebar={inSidebar} controlSize={controlSize} />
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
    const raw = readScopedMirror(FLOATING_POS_KEY);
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
  const rootRef = useRef<HTMLDivElement | null>(null);

  if (location !== 'floating' || omnibarPlaced) return null;

  const clamp = (next: FloatingPos): FloatingPos => ({
    x: Math.min(Math.max(0, next.x), Math.max(0, window.innerWidth - 320)),
    y: Math.min(Math.max(0, next.y), Math.max(0, window.innerHeight - 48)),
  });

  return (
    <div
      ref={rootRef}
      className="fixed z-40 flex w-80 items-center gap-1 rounded-(--omnibar-radius) border border-border bg-popover py-0.5 pe-2 ps-1 text-popover-foreground shadow-(--popover-shadow)"
      style={{ left: pos.x, top: pos.y }}
    >
      <Button
        variant="ghost"
        size="icon-sm"
        type="button"
        aria-label="Drag omnibar"
        className="flex h-8 w-6 shrink-0 cursor-grab touch-none items-center justify-center rounded-(--omnibar-chip-radius) text-muted-foreground hover:bg-accent active:cursor-grabbing"
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          const startX = event.clientX;
          const startY = event.clientY;
          const origin = pos;
          const at = (clientX: number, clientY: number) =>
            clamp({ x: origin.x + (clientX - startX), y: origin.y + (clientY - startY) });
          // Per frame: compositor transform only; commit left/top
          // state + persistence once on release.
          beginPointerDrag(event.currentTarget, event.pointerId, {
            onMove: (clientX, clientY) => {
              const next = at(clientX, clientY);
              if (rootRef.current) {
                rootRef.current.style.transform = `translate3d(${next.x - origin.x}px, ${next.y - origin.y}px, 0)`;
              }
            },
            onEnd: (clientX, clientY) => {
              const next = at(clientX, clientY);
              if (rootRef.current) rootRef.current.style.transform = '';
              setPos(next);
              try {
                writeScopedMirror(FLOATING_POS_KEY, JSON.stringify(next));
              } catch {
                // position just won't persist
              }
            },
            onCancel: () => {
              if (rootRef.current) rootRef.current.style.transform = '';
            },
          });
        }}
      >
        <GripVertical className="size-4" />
      </Button>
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
 * showing where you are — workspace, then the active panel or the open
 * file's path (UX §2 breadcrumbs). Each crumb navigates on click
 * (workspace/search opens the palette, panel/folder/file focus their
 * surface); sparkle opens Agent. Styled from the omnibar theme vars.
 */
export function CommandCentre() {
  const { t } = useTranslation();
  // window.commandCenter: master switch over the placed element.
  const commandCenter = useSetting<boolean>('window.commandCenter') !== false;
  // agent.commandCenterEnabled: governs only the agent sparkle.
  const agentEnabled = useSetting<boolean>('chat.commandCenterEnabled') !== false;
  const binding = usePaletteBinding();
  const activeRepo = useAppStore((state) => state.activeRepo);
  const activePanelId = useAppStore((state) => state.activePanelId);
  const activeDatabaseTable = useAppStore((state) => state.activeDatabaseTable);
  const workspace = activeRepo.fullName ?? activeRepo.label;
  if (!commandCenter) return null;
  const crumbs = resolveLocationCrumbs({
    workspace,
    panelId: activePanelId,
    panelTitle: activePanelId ? panelTitle(activePanelId) : null,
    filePath: activeFilePathFromPanelId(activePanelId),
    databaseTable: activePanelId === 'data' ? activeDatabaseTable : null,
  });
  const searchLabel = t('commandCentre.search', {
    defaultValue: 'Search files and commands',
  });
  return (
    <div className="flex min-w-0 flex-1 items-center justify-center gap-(--shell-spacing)">
      <nav
        aria-label={t('location.label', { defaultValue: 'Current location' })}
        data-location-breadcrumbs
        className="flex h-[calc(var(--chrome-element-height)-2*var(--shell-spacing))] w-full max-w-xl min-w-0 items-center justify-center gap-0.5 rounded-(--omnibar-radius) border border-(--omnibar-border) bg-(--omnibar-background) px-2 text-sm text-muted-foreground"
      >
        <Tip content={searchLabel} shortcut={binding}>
          <Button
            variant="ghost"
            size="icon-sm"
            type="button"
            onClick={() => openGlobalPalette()}
            aria-label={searchLabel}
            className="flex shrink-0 items-center rounded-md p-1 hover:text-foreground"
          >
            <Search className="size-3.5" />
          </Button>
        </Tip>
        {crumbs.map((crumb, index) => (
          <span key={crumb.id} className="flex min-w-0 items-center gap-0.5">
            {index > 0 ? <ChevronRight className="size-3.5 shrink-0" aria-hidden /> : null}
            <Button
              variant="ghost"
              size="sm"
              type="button"
              aria-current={crumb.current ? 'page' : undefined}
              onClick={() => {
                if (crumb.target === 'palette') openGlobalPalette();
                else if (crumb.target) openPanel(crumb.target as PanelId);
              }}
              className={`min-w-0 truncate rounded-md px-1 py-0.5 hover:text-foreground ${
                crumb.current ? 'font-medium text-foreground' : ''
              }`}
            >
              {crumb.label}
            </Button>
          </span>
        ))}
      </nav>
      {agentEnabled ? (
        <Tip content={t('agent', { defaultValue: 'Agent' })}>
          <Button
            variant="ghost"
            size="icon"
            type="button"
            onClick={() => openPanel('agent')}
            aria-label={t('agent', { defaultValue: 'Agent' })}
            className="flex size-(--chrome-element-height) shrink-0 items-center justify-center rounded-(--radius) text-muted-foreground hover:bg-accent hover:text-accent-foreground"
          >
            <Sparkles className="size-4" />
          </Button>
        </Tip>
      ) : null}
    </div>
  );
}
