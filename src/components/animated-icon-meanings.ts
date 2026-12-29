/**
 * Animation-meaning audit (UX §14): what each animated icon's motion
 * means, read from the lucide-animated variants themselves. Every
 * entry animates the glyph's own semantics — a directional nudge
 * toward its action, a draw-on of its strokes, rotation of a thing
 * that rotates, a blink, a writing scribble. Pure wiggle (rotate
 * back-and-forth with no semantic direction) does not ship: Github
 * and MessageSquare were removed from ANIMATED_ICON_SET by this
 * audit and render static. Gate: .dev/tests/unit/icon-craft.test.ts
 * asserts this catalogue covers the animated set exactly.
 */
export type IconAnimationMeaning =
  | 'directional' // nudges toward the action it triggers
  | 'draw-on' // strokes draw themselves in reading order
  | 'rotation' // a thing that rotates, rotates
  | 'state' // shows the state change it toggles
  | 'writing' // pen/pencil scribble
  | 'blink' // eye/cursor/key blink
  | 'expand-contract' // corners move out/in
  | 'pulse'; // emphasis pulse of a live/attention glyph

export const ANIMATED_ICON_MEANINGS: Record<string, IconAnimationMeaning> = {
  ArrowDown: 'directional',
  ArrowUp: 'directional',
  Bot: 'blink',
  Box: 'draw-on',
  Brain: 'pulse',
  Check: 'draw-on',
  ChevronDown: 'directional',
  ChevronLeft: 'directional',
  ChevronRight: 'directional',
  ChevronUp: 'directional',
  ChevronsUpDown: 'directional',
  Clock: 'rotation',
  Compass: 'rotation',
  Copy: 'state',
  CornerDownLeft: 'directional',
  Database: 'draw-on',
  Download: 'directional',
  Earth: 'draw-on',
  Eye: 'blink',
  EyeOff: 'draw-on',
  FilePenLine: 'writing',
  FileText: 'draw-on',
  FolderOpen: 'state',
  FolderPlus: 'draw-on',
  FolderTree: 'draw-on',
  GitBranch: 'draw-on',
  GitCommitHorizontal: 'draw-on',
  GitPullRequest: 'draw-on',
  GripVertical: 'pulse',
  Key: 'rotation',
  Keyboard: 'blink',
  LayoutGrid: 'expand-contract',
  List: 'draw-on',
  Lock: 'state',
  LogOut: 'directional',
  MapPin: 'directional',
  Maximize: 'expand-contract',
  Maximize2: 'expand-contract',
  Minimize: 'expand-contract',
  PanelLeftClose: 'directional',
  PanelLeftOpen: 'directional',
  PanelRightOpen: 'directional',
  PenTool: 'writing',
  Play: 'directional',
  Plus: 'rotation',
  Redo: 'rotation',
  RefreshCw: 'rotation',
  RotateCcw: 'rotation',
  Search: 'directional',
  Send: 'directional',
  Settings: 'rotation',
  Sparkles: 'pulse',
  SquarePen: 'writing',
  Terminal: 'blink',
  Undo: 'rotation',
  Upload: 'directional',
  Workflow: 'draw-on',
  X: 'draw-on',
};
