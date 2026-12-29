/** Keyboard-only task scripts (§23): named steps, headless-runnable. */
export interface KeyboardTask {
  id: string;
  steps: string[];
}

export function keyboardTaskScripts(): KeyboardTask[] {
  return [
    {
      id: 'sign-in',
      steps: ['Tab to email', 'Type email', 'Tab to password', 'Type password', 'Enter'],
    },
    { id: 'open-file', steps: ['Mod+P', 'Type file name', 'ArrowDown', 'Enter'] },
    { id: 'commit', steps: ['Open Source Control', 'Tab to message', 'Type message', 'Mod+Enter'] },
    { id: 'send-agent-message', steps: ['Open Agent', 'Tab to composer', 'Type message', 'Enter'] },
    {
      id: 'unlock-vault',
      steps: ['Open Keychain', 'Tab to passphrase', 'Type passphrase', 'Enter'],
    },
  ];
}
