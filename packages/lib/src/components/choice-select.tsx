'use client';

import * as React from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';

/**
 * DockFlow choice select: the styled replacement for a native
 * `<select>`. Options are declared as `<option>` children exactly
 * like the native element (static, mapped, or grouped), and are
 * rendered through the shared Select primitives, so the dropdown
 * follows the theme tokens instead of the browser's unstyled list.
 * Values are strings; an empty-string option is a real choice and
 * round-trips as ''.
 */

const EMPTY = '\u0000dockflow-empty-option';

interface ChoiceOption {
  value: string;
  label: string;
  disabled?: boolean | undefined;
}

function textOf(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (React.isValidElement(node)) {
    return textOf((node.props as { children?: React.ReactNode }).children);
  }
  return '';
}

function collectOptions(children: React.ReactNode, group?: string): ChoiceOption[] {
  const out: ChoiceOption[] = [];
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    const props = child.props as {
      value?: string | number;
      label?: string;
      disabled?: boolean | undefined;
      children?: React.ReactNode | undefined;
    };
    if (child.type === 'optgroup') {
      out.push(...collectOptions(props.children, props.label));
    } else if (child.type === 'option') {
      const label = props.label ?? textOf(props.children);
      out.push({
        value: String(props.value ?? label),
        label: group ? `${group}: ${label}` : label,
        disabled: props.disabled,
      });
    } else if (child.type === React.Fragment) {
      out.push(...collectOptions(props.children, group));
    }
  });
  return out;
}

export interface ChoiceSelectProps {
  value?: string | number | readonly string[] | undefined;
  defaultValue?: string | number | undefined;
  onValueChange?: ((value: string) => void) | undefined;
  onValuesChange?: ((values: string[]) => void) | undefined;
  multiple?: boolean | undefined;
  disabled?: boolean | undefined;
  required?: boolean | undefined;
  id?: string | undefined;
  name?: string | undefined;
  title?: string | undefined;
  /** Trigger size; `default` matches the NumericInput/Input height
   * and --input-radius, `sm` is the compact density-sm height. */
  size?: 'sm' | 'default' | undefined;
  className?: string | undefined;
  'aria-label'?: string | undefined;
  'aria-invalid'?: React.AriaAttributes['aria-invalid'] | undefined;
  'aria-required'?: React.AriaAttributes['aria-required'] | undefined;
  'aria-describedby'?: string | undefined;
  children?: React.ReactNode | undefined;
}

export function ChoiceSelect({
  value,
  defaultValue,
  onValueChange,
  onValuesChange,
  multiple,
  disabled,
  required,
  name,
  id,
  size = 'sm',
  className,
  children,
  ...rest
}: ChoiceSelectProps) {
  const options = collectOptions(children);
  const encode = (v: string) => (v === '' ? EMPTY : v);
  const decode = (v: string) => (v === EMPTY ? '' : v);
  const items = options.map((o) => ({ value: encode(o.value), label: o.label }));
  const current =
    value === undefined
      ? undefined
      : Array.isArray(value)
        ? value.map(encode)
        : encode(String(value));
  return (
    <Select
      items={items}
      multiple={multiple}
      disabled={disabled}
      required={required}
      name={name}
      value={current}
      defaultValue={defaultValue === undefined ? undefined : encode(String(defaultValue))}
      onValueChange={(next: string | string[] | null) => {
        if (Array.isArray(next)) onValuesChange?.(next.map(decode));
        else if (next !== null) onValueChange?.(decode(next));
      }}
    >
      <SelectTrigger
        id={id}
        size={size}
        className={className}
        aria-label={rest['aria-label']}
        aria-invalid={rest['aria-invalid']}
        aria-required={rest['aria-required']}
        aria-describedby={rest['aria-describedby']}
        title={rest.title}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={encode(option.value)} disabled={option.disabled}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
