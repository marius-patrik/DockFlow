import type { ProjectLocalSettings } from './project';

export function defaultProjectLocal(): ProjectLocalSettings {
  return {
    raw: {
      board: {
        active_layer: 0,
        active_netclass: 'Default',
        auto_track_width: false,
        hidden_layers: [],
        hidden_nets: [],
        net_color_mode: 1,
        opacity: {},
        selection_filter: {},
      },
      meta: { version: 3 },
      project: { files: [] },
      schematic: { annotate_dlg: {}, legacy_lib_dir: '', legacy_lib_list: [] },
    },
  };
}
