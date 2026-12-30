/** Copilot's assignable-actor login, as GitHub reports it. */
export function isCopilotLogin(login: string): boolean {
  return login.toLowerCase() === 'copilot' || login.toLowerCase() === 'copilot-swe-agent[bot]';
}
