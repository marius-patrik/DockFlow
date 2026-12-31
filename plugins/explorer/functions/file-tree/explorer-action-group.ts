/**
 * Default context-menu group for an Explorer file/folder action.
 * Primary actions (open, clipboard verbs, copy path, rename, delete)
 * stay top-level; secondary actions collect into named submenus so the
 * right-click menu stays short. This is only the default grouping —
 * `general.contextMenu` config regroups any action (including back to
 * `primary`) per target type, and every action stays reachable.
 */
export function explorerActionGroup(actionId: string): string {
  switch (actionId) {
    case 'file.new-file':
    case 'file.new-folder':
      return 'New';
    case 'file.favourite':
    case 'file.tags':
      return 'Organize';
    case 'file.open-in-music':
    case 'file.add-to-music-library':
      return 'Music';
    default:
      return 'primary';
  }
}
