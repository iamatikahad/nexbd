'use client';

// Central icon system — Lucide only. Emoji are never used as UI icons.
import {
  Home, MessageCircle, Camera, Video, Bell, Store, UtensilsCrossed, Car,
  Briefcase, LayoutGrid, Users, Banknote, Wallet, User, LifeBuoy, Settings,
  ShieldCheck, Search, Plus, Send, Paperclip, Mic, Phone, VideoIcon,
  MoreHorizontal, Pin, Star, Archive, Trash2, Reply, Forward, Copy,
  CheckCheck, Check, Clock, Download, FileText, Image as ImageIcon,
  Play, Pause, Volume2, Smile, Heart, ThumbsUp, Eye, Lock, Unlock,
  Filter, Folder, FolderPlus, CalendarClock, BarChart3, HelpCircle,
  LogOut, ChevronLeft, ChevronRight, ChevronDown, X, Edit3, Share, Share2,
  Flag, Ban, UserPlus, UserMinus, CheckCircle2, AlertTriangle, Info,
  ShoppingCart, Package, CreditCard, Landmark, QrCode, ScanLine,
  Languages, Sparkles, Bot, Shield, Smartphone, KeyRound, Fingerprint,
  BellOff, VolumeX, CircleDot, MapPin, Navigation, Utensils, Coffee,
  IceCreamCone, ShoppingBag, BadgeCheck, Crown, Gift, Megaphone,
  ClipboardList, Truck, Percent, Tag, ArrowLeft, ArrowRight, RefreshCw,
  RotateCcw, Link2, ExternalLink, Grid3x3, List, Sun, Moon, Monitor,
  Type, Contrast, BellRing, Mail, Globe, CameraIcon, ImagePlus,
  MessageSquare, PhoneCall, PhoneOff, MicOff, ScreenShare, UsersRound,
  Building2, Store as StoreIcon, WalletCards, CircleUserRound,
  SquarePen, Ellipsis, SmilePlus, Sticker, EyeOff, PinOff, Bookmark,
  HandHeart, Laugh, Drama, Frown, Angry,
  ShieldAlert, KeySquare, History, FolderOpen, Inbox, SendHorizonal,
  GraduationCap, Stethoscope, Plane, Wrench, HeartPulse, Baby,
  Hotel, ScrollText, Siren, BookOpen, Podcast, PanelLeft, PanelLeftOpen,
  Droplet, Droplets, Building, Ambulance,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { SolidIcon, SOLID_ICONS } from './solid-icons';

const MAP: Record<string, LucideIcon> = {
  home: Home, chat: MessageCircle, moments: Camera, video: Video,
  alerts: Bell, market: Store, food: UtensilsCrossed, rides: Car,
  business: Briefcase, miniapps: LayoutGrid, friends: Users,
  payments: Banknote, wallet: Wallet, profile: CircleUserRound,
  support: LifeBuoy, account: Smartphone, admin: ShieldCheck,
  search: Search, plus: Plus, send: Send, attach: Paperclip, mic: Mic,
  phone: Phone, videocall: VideoIcon, more: MoreHorizontal, pin: Pin,
  star: Star, archive: Archive, trash: Trash2, reply: Reply, forward: Forward,
  copy: Copy, checkcheck: CheckCheck, check: Check, clock: Clock,
  download: Download, file: FileText, image: ImageIcon, play: Play,
  pause: Pause, volume: Volume2, smile: Smile, heart: Heart,
  thumbs: ThumbsUp, eye: Eye, lock: Lock, unlock: Unlock,
  filter: Filter, folder: Folder, folderplus: FolderPlus,
  calendar: CalendarClock, chart: BarChart3, help: HelpCircle,
  logout: LogOut, back: ChevronLeft, forward2: ChevronRight,
  down: ChevronDown, close: X, edit: Edit3, share: Share, share2: Share2, flag: Flag,
  ban: Ban, userplus: UserPlus, userminus: UserMinus,
  checkcircle: CheckCircle2, warn: AlertTriangle, info: Info,
  cart: ShoppingCart, package: Package, card: CreditCard, bank: Landmark,
  qr: QrCode, scan: ScanLine, languages: Languages, sparkles: Sparkles,
  bot: Bot, shield: Shield, phoneicon: Smartphone, key: KeyRound,
  fingerprint: Fingerprint, belloff: BellOff, mute: VolumeX,
  dot: CircleDot, pinmap: MapPin, nav: Navigation, utensils: Utensils,
  coffee: Coffee, icecream: IceCreamCone, bag: ShoppingBag,
  badge: BadgeCheck, crown: Crown, gift: Gift, megaphone: Megaphone,
  clipboard: ClipboardList, truck: Truck, percent: Percent, tag: Tag,
  arrowleft: ArrowLeft, arrowright: ArrowRight, refresh: RefreshCw,
  undo: RotateCcw, link: Link2, external: ExternalLink, grid: Grid3x3,
  list: List, sun: Sun, moon: Moon, monitor: Monitor, type: Type,
  contrast: Contrast, bellring: BellRing, mail: Mail, globe: Globe,
  camera: CameraIcon, imageplus: ImagePlus, msg: MessageSquare,
  phonecall: PhoneCall, phoneoff: PhoneOff, micoff: MicOff,
  screenshare: ScreenShare, users: UsersRound, building: Building2, cap: GraduationCap,
  storeicon: StoreIcon, walletcards: WalletCards, shieldalert: ShieldAlert,
  keysquare: KeySquare, history: History, folderopen: FolderOpen,
  inbox: Inbox, sendh: SendHorizonal, video2: Video,
  squarepen: SquarePen, ellipsis: Ellipsis, smileplus: SmilePlus,
  sticker: Sticker, eyeoff: EyeOff, user: User, briefcase: Briefcase, pinoff: PinOff,
  bookmark: Bookmark,
  care: HandHeart, haha: Laugh, wow: Drama, sad: Frown, angry: Angry,
  notify: BellRing,
  stetho: Stethoscope, plane: Plane, wrench: Wrench, pulse: HeartPulse,
  baby: Baby, hotel: Hotel, scroll: ScrollText, siren: Siren,
  book: BookOpen, podcast: Podcast,
  panel: PanelLeft, panelopen: PanelLeftOpen,
  settings: Settings,
  blood: Droplet, blooddrop: Droplets, hospital: Building, ambulance: Ambulance,
};

export function Icon({ name, size = 18, strokeWidth = 2, className, style, solid }: {
  name: string; size?: number; strokeWidth?: number; className?: string; style?: React.CSSProperties; solid?: boolean;
}) {
  if (solid && SOLID_ICONS[name]) {
    return <SolidIcon name={name} size={size} className={className} style={style} />;
  }
  const C = MAP[name] || CircleDot;
  return <C size={size} strokeWidth={strokeWidth} className={className} style={style} aria-hidden="true" />;
}
