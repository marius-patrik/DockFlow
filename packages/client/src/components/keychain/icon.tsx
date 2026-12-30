import {
  BookTextIcon,
  CheckIcon,
  ClockIcon,
  CopyIcon,
  CreditCardIcon,
  DownloadIcon,
  EyeIcon,
  EyeOffIcon,
  FingerprintIcon,
  FolderOpenIcon,
  HeartIcon,
  IdCardIcon,
  KeyIcon,
  KeySquareIcon,
  LayoutGridIcon,
  LockIcon,
  LockKeyholeIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  ShieldCheckIcon,
  SquarePenIcon,
  UploadIcon,
} from 'lucide-animated';
import type { ComponentType } from 'react';
import type { IconProps } from '@/components/AnimatedIcon';
import { animatedIcon } from '@/components/animated-icon';
import type { KeychainItemType } from '@/lib/keychain-types';

/**
 * Keychain icons via the shared AnimatedIcon wrapper (parent-button hover
 * triggers the animation, Tailwind size classes work, reduced-motion and
 * the appearance.animateIcons setting are honoured).
 *
 * Static lucide-react icons are only used where lucide-animated has no
 * equivalent: Star (favourite), Trash2 (trash), QrCode, Camera, Dices
 * (generator), Folder (plain folder), RotateCcw (restore — animated
 * RotateCcw exists in the shared wrapper but is not re-exported here to
 * keep one import site per file; panel imports it from lucide-react).
 */

export type KeychainIcon = ComponentType<IconProps>;

export const Key = animatedIcon(KeyIcon, 'Key');
export const Fingerprint = animatedIcon(FingerprintIcon, 'Fingerprint');
export const Clock = animatedIcon(ClockIcon, 'Clock');
export const CreditCard = animatedIcon(CreditCardIcon, 'CreditCard');
export const IdCard = animatedIcon(IdCardIcon, 'IdCard');
export const BookText = animatedIcon(BookTextIcon, 'BookText');
export const KeySquare = animatedIcon(KeySquareIcon, 'KeySquare');
export const Lock = animatedIcon(LockIcon, 'Lock');
export const LockKeyhole = animatedIcon(LockKeyholeIcon, 'LockKeyhole');
export const ShieldCheck = animatedIcon(ShieldCheckIcon, 'ShieldCheck');
export const Copy = animatedIcon(CopyIcon, 'Copy');
export const Check = animatedIcon(CheckIcon, 'Check');
export const Eye = animatedIcon(EyeIcon, 'Eye');
export const EyeOff = animatedIcon(EyeOffIcon, 'EyeOff');
export const RefreshCw = animatedIcon(RefreshCwIcon, 'RefreshCw');
export const Plus = animatedIcon(PlusIcon, 'Plus');
export const Search = animatedIcon(SearchIcon, 'Search');
export const Heart = animatedIcon(HeartIcon, 'Heart');
export const LayoutGrid = animatedIcon(LayoutGridIcon, 'LayoutGrid');
export const FolderOpen = animatedIcon(FolderOpenIcon, 'FolderOpen');
export const PanelLeftClose = animatedIcon(PanelLeftCloseIcon, 'PanelLeftClose');
export const PanelLeftOpen = animatedIcon(PanelLeftOpenIcon, 'PanelLeftOpen');
export const SquarePen = animatedIcon(SquarePenIcon, 'SquarePen');
export const Upload = animatedIcon(UploadIcon, 'Upload');
export const Download = animatedIcon(DownloadIcon, 'Download');

export const ITEM_TYPE_ICONS: Record<KeychainItemType, KeychainIcon> = {
  login: Key,
  passkey: Fingerprint,
  otp: Clock,
  card: CreditCard,
  identity: IdCard,
  note: BookText,
  key: KeySquare,
};

/** Render the icon for an item type (map-friendly). */
export function ItemTypeIcon({
  type,
  className = 'size-4',
}: {
  type: KeychainItemType;
  className?: string;
}) {
  const Icon = ITEM_TYPE_ICONS[type];
  return <Icon className={className} />;
}
