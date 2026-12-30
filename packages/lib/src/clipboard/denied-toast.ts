import { toast } from '../components/ui/toast';

export function deniedToast(action: string) {
  toast.add({
    title: `Clipboard ${action} blocked`,
    description:
      action === 'paste'
        ? 'The browser denied clipboard access. Use ⌘V / Ctrl+V instead.'
        : 'The browser denied clipboard access.',
  });
}
