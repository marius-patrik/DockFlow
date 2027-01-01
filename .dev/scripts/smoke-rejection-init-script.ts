/** Init script installed before any app code: captures unhandled
 * promise rejections Playwright's pageerror may not surface. The
 * runner drains `window.__dockflowSmokeRejections` after settle. */
export const SMOKE_REJECTION_INIT_SCRIPT = `
window.__dockflowSmokeRejections = [];
window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason;
  window.__dockflowSmokeRejections.push(
    String(reason && reason.stack ? reason.stack : reason).slice(0, 500),
  );
});
`;
