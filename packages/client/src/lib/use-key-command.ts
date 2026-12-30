import { useEffect, useRef } from 'react';
import type { KeyCommand } from './keybindings';
import { registerCommand } from './register-command';

/**
 * Register a command for the component's lifetime; handler stays fresh
 * via a ref. Registering in a deps-less effect (dispose + re-register
 * every render) emits on every render, which loops forever in any
 * component that also subscribes to useKeybindingsVersion.
 */
export function useKeyCommand(command: KeyCommand) {
  const handlerRef = useRef(command.handler);
  handlerRef.current = command.handler;
  const whenRef = useRef(command.when);
  whenRef.current = command.when;
  const { id, label, category, defaultBinding, allowInInput, whenClause, argument } = command;
  useEffect(
    () =>
      registerCommand({
        id,
        label,
        category,
        defaultBinding,
        allowInInput,
        whenClause,
        argument,
        when: () => whenRef.current?.() ?? true,
        handler: (value) => handlerRef.current?.(value),
      }),
    [id, label, category, defaultBinding, allowInInput, whenClause, argument],
  );
}
