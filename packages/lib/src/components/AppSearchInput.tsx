import { cn } from 'cn';
import type { ReactNode } from 'react';
import { Search } from '../components/AnimatedIcon';
import { Input } from '../components/ui/input';

/**
 * The one app search/filter input: same icon, inset, height (the
 * `--input-height` density token) and text size on every surface —
 * Explorer, Search, Database, Repository, Keychain, Problems,
 * Preferences — so app inputs are symmetric with each other and with
 * the omnibar. Whether it renders at all is the caller's
 * `general.appSearchInputs` decision (`useAppSearchInputVisible`);
 * trailing overlay controls (match toggles) pass as children.
 */
export function AppSearchInput({
  value,
  onValueChange,
  placeholder,
  ariaLabel,
  className,
  inputClassName,
  list,
  onKeyDown,
  onFocus,
  children,
}: {
  value: string;
  onValueChange: (value: string) => void;
  placeholder: string;
  ariaLabel?: string | undefined;
  /** Wrapper layout (flex-1 in a toolbar row, block in a sidebar). */
  className?: string | undefined;
  /** Extra input classes, e.g. pe-20 for trailing overlay toggles. */
  inputClassName?: string | undefined;
  list?: string | undefined;
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement> | undefined;
  onFocus?: React.FocusEventHandler<HTMLInputElement> | undefined;
  children?: ReactNode;
}) {
  return (
    <div className={cn('relative min-w-0', className)} data-app-search-input>
      <Search className="pointer-events-none absolute top-1/2 start-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        onKeyDown={onKeyDown}
        onFocus={onFocus}
        placeholder={placeholder}
        aria-label={ariaLabel}
        list={list}
        className={cn('ps-7 text-sm', inputClassName)}
      />
      {children}
    </div>
  );
}
