import { Input } from '@dockflow/lib/components/ui/input';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { firstSuggestionHighlight } from '@dockflow/lib/omnibar/first-suggestion-highlight';
import { moveSuggestionHighlight } from '@dockflow/lib/omnibar/move-suggestion-highlight';
import { cn } from 'cn';
import { type KeyboardEvent as ReactKeyboardEvent, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight, CornerDownLeft, Search, Send } from '@/components/AnimatedIcon';
import { FormErrorSummary } from '@/components/form-error-summary';
import { LocationSwitcher } from '@/components/LocationSwitcher';
import { RequiredMark } from '@/components/required-mark';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { Kbd, KbdGroup } from '@/components/ui/kbd';
import { useChromePlan } from '@/hooks/use-breakpoint';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { computedThemeVar } from '@/lib/computed-theme-var';
import { firstFormErrorFieldId } from '@/lib/form-errors/first-form-error-field-id';
import { validateRequiredText } from '@/lib/form-errors/validate-required-text';
import { getActiveOmnibarContribution } from '@/lib/get-active-omnibar-contribution';
import type { OmnibarSuggestion } from '@/lib/omnibar';
import { openGlobalPalette } from '@/lib/open-global-palette';
import { parseThemeVarNumber } from '@/lib/parse-theme-var-number';
import { registerOmnibarFocusHandler } from '@/lib/register-omnibar-focus-handler';
import { setOmnibarGlobalMode } from '@/lib/set-omnibar-global-mode';
import { isShellElementVisible } from '@/lib/shell-layout';
import { useActiveOmnibarContribution } from '@/lib/use-active-omnibar-contribution';
import { useOmnibarMode } from '@/lib/use-omnibar-mode';
import { useSetting } from '@/lib/use-setting';
import { useAppStore } from '@/store/app-store';
import type { OmnibarVariant } from './Omnibar';
import { SuggestionIcon } from './Omnibar-suggestion-icon';
import { usePaletteBinding } from './Omnibar-use-palette-binding';

export function OmnibarBar({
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
  // The 100% cap is the bar-pressure release (#1854): the omnibar is
  // the flexible absorber, so its floor yields to the width the shell
  // actually allocated instead of pushing fixed-content neighbours
  // (menubar, repo selector, app-version readout) below their
  // intrinsic width. At unconstrained widths the adjustable
  // --omnibar-min-width floor holds exactly as before.
  const themeOmnibarMin = parseThemeVarNumber(computedThemeVar('--omnibar-min-width'), 0, 0, 960);
  const omnibarMinWidth =
    variant === 'header' || variant === 'statusbar'
      ? `min(${themeOmnibarMin > 0 ? themeOmnibarMin : chromePlan.omnibarMinWidthPx}px, 45vw, 100%)`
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
          setHighlighted(firstSuggestionHighlight(results ?? []));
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
      setHighlighted((current) => moveSuggestionHighlight(suggestions, current, 1));
    } else if (event.key === 'ArrowUp' && hasSuggestions) {
      event.preventDefault();
      setDropdownOpen(true);
      setHighlighted((current) => moveSuggestionHighlight(suggestions, current, -1));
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
        <Textarea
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
        <Input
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
            size="icon"
            type="button"
            aria-label={contribution.submitLabel ?? t('omnibar.open', { defaultValue: 'Open' })}
            className="group flex [--square-button-size:calc(var(--chrome-element-height)_-_2*var(--shell-spacing))] items-center justify-center rounded-(--omnibar-chip-radius) text-muted-foreground outline-none focus-visible:ring-(length:--ring-width) focus-visible:ring-ring/50 disabled:opacity-40"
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
          onMouseLeave={() => setHighlighted(firstSuggestionHighlight(suggestions))}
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
