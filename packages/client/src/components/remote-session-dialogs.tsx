import { RemoteHostKeyPromptDialog } from './remote-host-key-prompt-dialog';
import { RemoteNeedsAuthDialog } from './remote-needs-auth-dialog';

/** Session dialogs that must be mounted once at shell level. */
export function RemoteSessionDialogs() {
  return (
    <>
      <RemoteHostKeyPromptDialog />
      <RemoteNeedsAuthDialog />
    </>
  );
}
