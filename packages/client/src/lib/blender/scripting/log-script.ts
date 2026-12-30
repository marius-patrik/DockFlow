import type { BlenderScripting } from '../scene-types';

export function logScript(
  scripting: BlenderScripting,
  level: 'info' | 'warning' | 'error',
  message: string,
): void {
  scripting.infoLog = [
    ...scripting.infoLog.slice(-499),
    { at: Date.now(), level, message: message.slice(0, 2000) },
  ];
}
