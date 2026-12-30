import type { BlenderScripting } from '../scene-types';
import { bundledAddons } from './bundled-addons';

export function defaultScripting(): BlenderScripting {
  return {
    texts: [
      {
        id: 'text-welcome',
        name: 'welcome.py',
        source: 'import bpy\n\nfor obj in bpy.data.objects:\n    print(obj.name, obj.location)\n',
        autoRun: false,
        trusted: true,
        registered: false,
      },
    ],
    activeTextId: 'text-welcome',
    frameCurrent: 1,
    registered: [],
    handlers: [],
    timers: [],
    keymaps: [],
    addons: bundledAddons(),
    repositories: [
      {
        id: 'extensions-blender-org',
        name: 'extensions.blender.org',
        url: 'https://extensions.blender.org/api/v1/extensions',
        index: [],
      },
    ],
    driverFunctions: [],
    customProperties: {},
    consoleHistory: [],
    consoleVars: {},
    trust: { autoRunEnabled: false, runOnLoad: false, trustedTextIds: ['text-welcome'] },
    limits: { maxSteps: 200000, maxOutputLines: 500, timeoutMs: 5000 },
    infoLog: [],
    jobs: [],
  };
}
