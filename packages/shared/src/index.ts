// NexBD shared constants, types, and validation helpers

export const APP_NAME = 'NexBD';
export const DEFAULT_LOCALE = 'bn';
export const DEFAULT_TIMEZONE = 'Asia/Dhaka';
export const CURRENCY = 'BDT';

// Bangladesh mobile: 01[3-9]XXXXXXXX, accepts +880/880/01 prefixes
export const BD_PHONE_REGEX = /^\+?880?1[3-9]\d{8}$/;

export function normalizeBdPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('880')) return `+${digits}`;
  if (digits.startsWith('0')) return `+88${digits}`;
  return `+${digits}`;
}

export function isValidBdPhone(phone: string): boolean {
  const normalized = normalizeBdPhone(phone);
  return /^\+8801[3-9]\d{8}$/.test(normalized);
}

export const USER_ROLES = [
  'USER', 'SELLER', 'MERCHANT', 'RESTAURANT', 'DELIVERY_PARTNER', 'DRIVER',
  'BUSINESS', 'DEVELOPER', 'CREATOR', 'ADMIN', 'SUPER_ADMIN',
] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const CONVERSATION_TYPES = ['DIRECT', 'GROUP', 'COMMUNITY', 'BROADCAST'] as const;
export type ConversationType = (typeof CONVERSATION_TYPES)[number];

export const MESSAGE_TYPES = [
  'TEXT', 'IMAGE', 'VIDEO', 'VOICE', 'FILE', 'AUDIO', 'LOCATION', 'CONTACT', 'SYSTEM', 'STICKER',
] as const;
export type MessageType = (typeof MESSAGE_TYPES)[number];

export const ORDER_STATUSES = [
  'PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED',
] as const;

export const FOOD_ORDER_STATUSES = [
  'PLACED', 'CONFIRMED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED',
] as const;

export const RIDE_STATUSES = [
  'REQUESTED', 'ACCEPTED', 'STARTED', 'COMPLETED', 'CANCELLED',
] as const;

export const PAYMENT_STATUSES = ['INITIATED', 'PAID', 'FAILED', 'REFUNDED'] as const;

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  timestamp: string;
}

export interface ApiError {
  success: false;
  error: { code: string; message: string | string[]; path: string; timestamp: string };
}
