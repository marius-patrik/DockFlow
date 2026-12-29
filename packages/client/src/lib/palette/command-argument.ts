/**
 * Command argument prompt (UX §2): a command that needs one value
 * declares it, and the palette collects it inline as a second step
 * instead of running blind or opening a separate dialog. The handler
 * receives the trimmed value; keybinding invocation passes none, so
 * argument commands stay palette-first (bindable, but the binding
 * runs the handler with `undefined` and it can fall back).
 */
export interface CommandArgument {
  /** What the value is, shown as the prompt chip: "File path". */
  prompt: string;
  /** Example value, shown as the input placeholder. */
  placeholder: string;
  /** Empty values are rejected inline when true (the default). */
  required?: boolean | undefined;
}
