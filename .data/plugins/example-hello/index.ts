// Example .data drop-in plugin: copy this folder, rename it, and set
// manifest.json id to the folder name. The entry default-exports the
// definePlugin shape ({ name, inject?, apply }); the loader enables it
// through @dockflow/lib/plugin, so drop-in code imports nothing from
// the app to declare itself. Register contributions on ctx in apply
// and return a disposer (or use ctx.effect) for everything that must
// revert on disable. Editing any file in this folder reloads the
// plugin live; keep durable data outside the folder, because the
// entry runs from a snapshot under .data/plugin-runtime/.
export default {
  name: 'example-hello',
  apply: () => () => {},
};
