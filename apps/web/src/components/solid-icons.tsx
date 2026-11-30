'use client';

// Solid (filled) icon variants for ACTIVE states — Facebook-style nav.
// Heroicons solid set where metaphors match; hand-drawn solid glyphs
// for icons Heroicons doesn't cover (car, stethoscope, siren, baby, fingerprint).
import type { ComponentType, SVGProps } from 'react';
import {
  HomeIcon, ChatBubbleLeftRightIcon, ChatBubbleOvalLeftIcon, PhoneIcon,
  UsersIcon, UserGroupIcon, PhotoIcon, BuildingStorefrontIcon, TagIcon,
  CakeIcon, Squares2X2Icon, WalletIcon, BanknotesIcon, UserCircleIcon,
  BellIcon, QuestionMarkCircleIcon, Cog6ToothIcon, ShieldCheckIcon,
  PencilSquareIcon, EnvelopeIcon, ArchiveBoxIcon, VideoCameraIcon,
  GiftIcon, BriefcaseIcon, KeyIcon, WrenchScrewdriverIcon, PaperAirplaneIcon,
  CpuChipIcon, TruckIcon, HeartIcon, ExclamationTriangleIcon, MapPinIcon,
  EyeIcon, MagnifyingGlassIcon, PlusIcon, PaperAirplaneIcon as SendIcon,
  PaperClipIcon, MicrophoneIcon, EllipsisHorizontalIcon, StarIcon,
  ArchiveBoxXMarkIcon, TrashIcon, ArrowUturnLeftIcon, ArrowRightIcon,
  CheckIcon, CheckBadgeIcon, LockClosedIcon, LockOpenIcon, GlobeAltIcon,
  MoonIcon, SunIcon, ArrowLeftIcon, ArrowRightStartOnRectangleIcon,
  UserIcon, CircleStackIcon, SignalIcon, MegaphoneIcon, CalendarDaysIcon,
} from '@heroicons/react/24/solid';

type IconCmp = ComponentType<SVGProps<SVGSVGElement>>;

function Solid({ children, ...rest }: { children: React.ReactNode } & SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...rest}>{children}</svg>
  );
}

// Hand-drawn solid glyphs (24x24, fill=currentColor)
const CarSolid: IconCmp = (p) => (
  <Solid {...p}><path d="M18.92 6.01A3.5 3.5 0 0 0 16.5 4.5h-9A3.5 3.5 0 0 0 5.08 6L3.6 9.6A1.5 1.5 0 0 0 3 10.8V17a2 2 0 0 0 2 2h1.5a2 2 0 0 0 2-2v-.5h7v.5a2 2 0 0 0 2 2H19a2 2 0 0 0 2-2v-6.2a1.5 1.5 0 0 0-.6-1.2L18.92 6.01ZM6.5 18.5A1.25 1.25 0 1 1 7.75 17.25 1.25 1.25 0 0 1 6.5 18.5Zm11 0a1.25 1.25 0 1 1 1.25-1.25 1.25 1.25 0 0 1-1.25 1.25ZM5.4 9.6 6.7 6.9A2.25 2.25 0 0 1 8.75 5.75h6.5a2.25 2.25 0 0 1 2.05 1.15l1.3 2.7H5.4Z" /></Solid>
);
const StethoSolid: IconCmp = (p) => (
  <Solid {...p}>
    {/* chest piece */}
    <circle cx="9" cy="16.5" r="3.4" />
    <circle cx="9" cy="16.5" r="1.4" fill="rgba(0,0,0,.28)" />
    {/* tube sweeping up to the earpiece */}
    <path d="M10.6 14.2C12.6 12.8 14.2 11.6 15.6 9.2" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    <path d="M15.6 9.2c1.6-.4 3 .1 3.7 1.5" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    {/* earpiece tips */}
    <circle cx="15.6" cy="8.8" r="1.5" />
    <circle cx="19.6" cy="11.4" r="1.5" />
  </Solid>
);
const SirenSolid: IconCmp = (p) => (
  <Solid {...p}>
    {/* light bar */}
    <rect x="3.5" y="11" width="17" height="5.5" rx="2.75" />
    {/* dome */}
    <path d="M9.5 11a2.5 2.5 0 0 1 5 0z" />
    {/* mount stem */}
    <rect x="10.8" y="16.5" width="2.4" height="3.2" rx="1" />
    {/* lens dots */}
    <circle cx="8" cy="13.75" r="1.15" fill="rgba(0,0,0,.3)" />
    <circle cx="16" cy="13.75" r="1.15" fill="rgba(0,0,0,.3)" />
  </Solid>
);
const BabySolid: IconCmp = (p) => (
  <Solid {...p}><path d="M12 2a5 5 0 0 0-5 5c0 1.9.9 3.5 2.2 4.4A8 8 0 0 0 4 18.9V21h16v-2.1a8 8 0 0 0-5.2-7.5A5 5 0 0 0 12 2Zm0 2a3 3 0 1 1 0 6 3 3 0 0 1 0-6Zm-6 14v-1.2a6 6 0 0 1 11.8-1.4l.2.4v2.2H6Zm12 0h-2.5v-1.8a1 1 0 0 1 2 0V18Z" /></Solid>
);
const FingerprintSolid: IconCmp = (p) => (
  <Solid {...p}><path d="M12 2a10 10 0 0 0-10 10c0 2 .6 3.9 1.6 5.5l1.3-1.1A8 8 0 1 1 12 4c-2.3 0-4.4.9-6 2.4l1.5 1.4A6 6 0 1 1 18 12c0 1-.2 2-.5 2.9l1.4 1.3c.6-1.2 1-2.6 1-4.2A10 10 0 0 0 12 2Zm0 4a6 6 0 0 0-6 6c0 .9.2 1.8.6 2.6l1.4-1.1A4 4 0 1 1 16 12c0-.6-.1-1.1-.3-1.6l1.4-1.3c.3.9.4 1.9.4 2.9a6 6 0 0 1-12 0c0-1.2.4-2.3 1-3.3L12 8Zm0 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm0 2a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z" /></Solid>
);
const DotSolid: IconCmp = (p) => (
  <Solid {...p}><circle cx="12" cy="12" r="10" /><circle cx="12" cy="12" r="4" fill="#000" opacity="0" /></Solid>
);
const StoreSolid: IconCmp = (p) => BuildingStorefrontIcon(p);

// Map lucide icon name -> solid component (used when nav item is active)
export const SOLID_ICONS: Record<string, IconCmp> = {
  home: HomeIcon,
  chat: ChatBubbleLeftRightIcon,
  phonecall: PhoneIcon,
  phone: PhoneIcon,
  videocall: VideoCameraIcon,
  users: UsersIcon,
  usersround: UserGroupIcon,
  people: UserGroupIcon,
  friends: UserGroupIcon,
  camera: PhotoIcon,
  moments: PhotoIcon,
  store: BuildingStorefrontIcon,
  storeicon: BuildingStorefrontIcon,
  market: BuildingStorefrontIcon,
  tag: TagIcon,
  deals: TagIcon,
  food: CakeIcon,
  utensils: CakeIcon,
  wrench: WrenchScrewdriverIcon,
  rides: CarSolid,
  car: CarSolid,
  travel: PaperAirplaneIcon,
  plane: PaperAirplaneIcon,
  health: HeartIcon,
  stetho: StethoSolid,
  pulse: HeartIcon,
  emergency: SirenSolid,
  siren: SirenSolid,
  learn: BookOpenIconSafe,
  book: BookOpenIconSafe,
  ai: CpuChipIcon,
  bot: CpuChipIcon,
  studio: VideoCameraIcon,
  video: VideoCameraIcon,
  video2: VideoCameraIcon,
  rewards: GiftIcon,
  gift: GiftIcon,
  family: BabySolid,
  baby: BabySolid,
  business: BriefcaseIcon,
  briefcase: BriefcaseIcon,
  developers: KeyIcon,
  key: KeyIcon,
  keysquare: KeyIcon,
  miniapps: Squares2X2Icon,
  grid: Squares2X2Icon,
  wallet: WalletIcon,
  payments: BanknotesIcon,
  banknote: BanknotesIcon,
  vault: FingerprintSolid,
  fingerprint: FingerprintSolid,
  profile: UserCircleIcon,
  user: UserIcon,
  usercircle: UserCircleIcon,
  notifications: BellIcon,
  alerts: BellIcon,
  bell: BellIcon,
  notify: BellIcon,
  support: QuestionMarkCircleIcon,
  help: QuestionMarkCircleIcon,
  account: Cog6ToothIcon,
  settings: Cog6ToothIcon,
  dot: DotSolid,
  circledot: DotSolid,
  admin: ShieldCheckIcon,
  shield: ShieldCheckIcon,
  shieldcheck: ShieldCheckIcon,
  squarepen: PencilSquareIcon,
  edit: PencilSquareIcon,
  mail: EnvelopeIcon,
  archive: ArchiveBoxIcon,
  archivebox: ArchiveBoxIcon,
  send: SendIcon,
  sendh: SendIcon,
  attach: PaperClipIcon,
  mic: MicrophoneIcon,
  more: EllipsisHorizontalIcon,
  star: StarIcon,
  check: CheckIcon,
  checkcircle: CheckBadgeIcon,
  badge: CheckBadgeIcon,
  lock: LockClosedIcon,
  unlock: LockOpenIcon,
  globe: GlobeAltIcon,
  languages: GlobeAltIcon,
  sun: SunIcon,
  moon: MoonIcon,
  back: ArrowLeftIcon,
  forward2: ArrowRightIcon,
  arrowleft: ArrowLeftIcon,
  arrowright: ArrowRightIcon,
  logout: ArrowRightStartOnRectangleIcon,
  search: MagnifyingGlassIcon,
  plus: PlusIcon,
  truck: TruckIcon,
  pinmap: MapPinIcon,
  nav: MapPinIcon,
  megaphone: MegaphoneIcon,
  calendar: CalendarDaysIcon,
  eye: EyeIcon,
  share: PaperAirplaneIcon,
};

// BookOpenIcon isn't in heroicons? it is — alias for safety
import { BookOpenIcon as BookOpenIconSafe } from '@heroicons/react/24/solid';

export function SolidIcon({ name, size = 20, className, style }: {
  name: string; size?: number; className?: string; style?: React.CSSProperties;
}) {
  const C = SOLID_ICONS[name];
  if (!C) return null;
  return <C width={size} height={size} className={className} style={style} aria-hidden="true" />;
}
