'use client';

import React from 'react';

/**
 * NexBD Premium App Icon Design System v3
 * 
 * Apple-quality app icon design with rich gradients, 3D depth, and premium finishing.
 * Inspired by Apple's official iOS app icons - Photos, Maps, Wallet, Health, Weather.
 * Each icon is a unique, custom-designed illustration with sophisticated visual polish.
 */

interface PremiumIconProps {
  name: string;
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}

// Division-based color families - rich, sophisticated palettes
const DIVISION_COLORS = {
  // Nex Connect: Blue, Cyan, Indigo
  connect: {
    primary: '#007AFF',
    secondary: '#0051D5',
    tertiary: '#003D99',
    accent: '#00C7FF',
  },
  // Nex Pay: Emerald, Teal, Green
  pay: {
    primary: '#34C759',
    secondary: '#248A3D',
    tertiary: '#1A5F2A',
    accent: '#30D158',
  },
  // Nex Market: Orange, Amber, Coral
  market: {
    primary: '#FF9500',
    secondary: '#FF6B00',
    tertiary: '#CC5500',
    accent: '#FFCC00',
  },
  // Nex Life: Violet, Purple, Blue
  life: {
    primary: '#AF52DE',
    secondary: '#8B3FD1',
    tertiary: '#6B2FA0',
    accent: '#BF5AF2',
  },
};

// Module-specific color variations within divisions
const MODULE_COLORS: Record<string, { primary: string; secondary: string; tertiary: string; accent: string }> = {
  // Nex Connect - Blue family
  chat: { primary: '#007AFF', secondary: '#0051D5', tertiary: '#003D99', accent: '#00C7FF' },
  phonecall: { primary: '#0A84FF', secondary: '#0066CC', tertiary: '#004499', accent: '#40C4FF' },
  friends: { primary: '#32ADE6', secondary: '#1C7CB8', tertiary: '#145A8A', accent: '#64D2FF' },
  moments: { primary: '#5856D6', secondary: '#3F3DC8', tertiary: '#2C2CA0', accent: '#7D7AFF' },
  community: { primary: '#AF52DE', secondary: '#8B3FD1', tertiary: '#6B2FA0', accent: '#BF5AF2' },
  notifications: { primary: '#FF9500', secondary: '#CC7700', tertiary: '#995500', accent: '#FFCC00' },
  studio: { primary: '#FF375F', secondary: '#D62B4F', tertiary: '#A0203A', accent: '#FF6B8A' },
  
  // Nex Pay - Green family
  wallet: { primary: '#34C759', secondary: '#248A3D', tertiary: '#1A5F2A', accent: '#30D158' },
  payments: { primary: '#30D158', secondary: '#1F9E46', tertiary: '#156E33', accent: '#63E6A4' },
  rewards: { primary: '#40C8E0', secondary: '#2A9CB5', tertiary: '#1E7385', accent: '#64E0F0' },
  
  // Nex Market - Orange/Amber family
  market: { primary: '#FF9500', secondary: '#FF6B00', tertiary: '#CC5500', accent: '#FFCC00' },
  deals: { primary: '#FF6B35', secondary: '#E04A1F', tertiary: '#B83A15', accent: '#FFB066' },
  food: { primary: '#FFCC00', secondary: '#E6B800', tertiary: '#B39500', accent: '#FFE066' },
  services: { primary: '#8E8E93', secondary: '#6B6B70', tertiary: '#4A4A4F', accent: '#AEAEB2' },
  rides: { primary: '#64D2FF', secondary: '#32ADE6', tertiary: '#1C7CB8', accent: '#96E4FF' },
  travel: { primary: '#5AC8FA', secondary: '#32ADE6', tertiary: '#1C7CB8', accent: '#96D9FF' },
  business: { primary: '#BF5AF2', secondary: '#9D3ED6', tertiary: '#752DA8', accent: '#D780FF' },
  
  // Nex Life - Violet/Purple family
  blood: { primary: '#FF453A', secondary: '#E03025', tertiary: '#B0251C', accent: '#FF6B60' },
  health: { primary: '#0A84FF', secondary: '#0066CC', tertiary: '#004499', accent: '#40C4FF' },
  emergency: { primary: '#FF6961', secondary: '#E04A41', tertiary: '#B83A33', accent: '#FF9E97' },
  learn: { primary: '#FFD60A', secondary: '#E6BF00', tertiary: '#B39500', accent: '#FFE066' },
  ai: { primary: '#BF5AF2', secondary: '#9D3ED6', tertiary: '#752DA8', accent: '#D780FF' },
  family: { primary: '#FF375F', secondary: '#D62B4F', tertiary: '#A0203A', accent: '#FF6B8A' },
  miniapps: { primary: '#64D2FF', secondary: '#32ADE6', tertiary: '#1C7CB8', accent: '#96E4FF' },
  vault: { primary: '#AEAEB2', secondary: '#8E8E93', tertiary: '#6B6B70', accent: '#C7C7CC' },
};

// Apple-quality app icons - unique illustrations for each module
const APP_ICONS: Record<string, React.ReactNode> = {
  // Nex Connect Icons
  chat: (
    <g>
      {/* Message bubble with gradient */}
      <defs>
        <linearGradient id="chat-bubble-grad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#00C7FF" />
          <stop offset="100%" stopColor="#007AFF" />
        </linearGradient>
        <linearGradient id="chat-bubble-shine" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" fill="url(#chat-bubble-grad)" />
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" fill="url(#chat-bubble-shine)" />
      {/* Message dots */}
      <circle cx="8" cy="12" r="1.5" fill="#fff" />
      <circle cx="12" cy="12" r="1.5" fill="#fff" />
      <circle cx="16" cy="12" r="1.5" fill="#fff" />
    </g>
  ),
  phonecall: (
    <g>
      <defs>
        <linearGradient id="phone-grad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#40C4FF" />
          <stop offset="100%" stopColor="#0A84FF" />
        </linearGradient>
        <linearGradient id="phone-shine" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" fill="url(#phone-grad)" />
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" fill="url(#phone-shine)" />
    </g>
  ),
  friends: (
    <g>
      <defs>
        <linearGradient id="friends-grad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#64D2FF" />
          <stop offset="100%" stopColor="#32ADE6" />
        </linearGradient>
        <linearGradient id="friends-shine" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* User group illustration */}
      <circle cx="12" cy="8" r="4" fill="url(#friends-grad)" />
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" fill="url(#friends-grad)" />
      <circle cx="18" cy="7" r="3" fill="url(#friends-grad)" opacity="0.8" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" fill="url(#friends-grad)" opacity="0.8" />
      {/* Shine overlay */}
      <circle cx="12" cy="8" r="4" fill="url(#friends-shine)" />
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" fill="url(#friends-shine)" />
    </g>
  ),
  moments: (
    <g>
      <defs>
        <linearGradient id="moments-grad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#7D7AFF" />
          <stop offset="100%" stopColor="#5856D6" />
        </linearGradient>
        <linearGradient id="moments-shine" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* Camera illustration */}
      <rect x="2" y="4" width="20" height="16" rx="3" fill="url(#moments-grad)" />
      <rect x="2" y="4" width="20" height="16" rx="3" fill="url(#moments-shine)" />
      {/* Camera details */}
      <circle cx="12" cy="12" r="5" fill="#fff" />
      <circle cx="12" cy="12" r="3" fill="url(#moments-grad)" />
      <circle cx="12" cy="12" r="1" fill="#fff" />
      {/* Viewfinder elements */}
      <rect x="4" y="6" width="4" height="2" rx="1" fill="#fff" opacity="0.8" />
      <rect x="4" y="16" width="4" height="2" rx="1" fill="#fff" opacity="0.8" />
    </g>
  ),
  community: (
    <g>
      <defs>
        <linearGradient id="community-grad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#BF5AF2" />
          <stop offset="100%" stopColor="#AF52DE" />
        </linearGradient>
        <linearGradient id="community-shine" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* Network/community illustration */}
      <circle cx="12" cy="12" r="3" fill="url(#community-grad)" />
      <circle cx="6" cy="6" r="2" fill="url(#community-grad)" opacity="0.7" />
      <circle cx="18" cy="6" r="2" fill="url(#community-grad)" opacity="0.7" />
      <circle cx="6" cy="18" r="2" fill="url(#community-grad)" opacity="0.7" />
      <circle cx="18" cy="18" r="2" fill="url(#community-grad)" opacity="0.7" />
      {/* Connection lines */}
      <path d="M8 8L10 10M14 14L16 16M8 16L10 14M14 10L16 8" stroke="url(#community-grad)" strokeWidth="1" opacity="0.6" />
      {/* Shine overlay */}
      <circle cx="12" cy="12" r="3" fill="url(#community-shine)" />
    </g>
  ),
  notifications: (
    <g>
      <defs>
        <linearGradient id="notifications-grad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFCC00" />
          <stop offset="100%" stopColor="#FF9500" />
        </linearGradient>
        <linearGradient id="notifications-shine" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* Bell illustration */}
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" fill="url(#notifications-grad)" />
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" fill="url(#notifications-shine)" />
      {/* Bell clapper */}
      <path d="M13.73 21a2 2 0 0 1-3.46 0" fill="url(#notifications-grad)" />
      {/* Notification dot */}
      <circle cx="19" cy="5" r="3" fill="#FF3B30" />
      <circle cx="19" cy="5" r="1.5" fill="#fff" />
    </g>
  ),
  studio: (
    <g>
      <defs>
        <linearGradient id="studio-grad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FF6B8A" />
          <stop offset="100%" stopColor="#FF375F" />
        </linearGradient>
        <linearGradient id="studio-shine" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* Studio/video illustration */}
      <rect x="2" y="2" width="20" height="20" rx="4" fill="url(#studio-grad)" />
      <rect x="2" y="2" width="20" height="20" rx="4" fill="url(#studio-shine)" />
      {/* Video elements */}
      <rect x="6" y="6" width="12" height="12" rx="2" fill="#fff" opacity="0.9" />
      <circle cx="12" cy="12" r="3" fill="url(#studio-grad)" />
      {/* Record indicator */}
      <circle cx="18" cy="18" r="2" fill="#FF3B30" />
      <circle cx="18" cy="18" r="1" fill="#fff" />
    </g>
  ),
  
  // Nex Pay Icons
  wallet: (
    <g>
      <defs>
        <linearGradient id="wallet-grad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#30D158" />
          <stop offset="100%" stopColor="#34C759" />
        </linearGradient>
        <linearGradient id="wallet-shine" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* Wallet illustration */}
      <path d="M21 12V7H5a2 2 0 0 1 0-4h14v4" fill="url(#wallet-grad)" />
      <path d="M3 5v14a2 2 0 0 0 2 2h16v-5" fill="url(#wallet-grad)" />
      <path d="M18 12a2 2 0 0 0 0 4h4v-4Z" fill="url(#wallet-grad)" />
      {/* Shine overlay */}
      <path d="M21 12V7H5a2 2 0 0 1 0-4h14v4" fill="url(#wallet-shine)" />
      <path d="M3 5v14a2 2 0 0 0 2 2h16v-5" fill="url(#wallet-shine)" />
      {/* Card detail */}
      <rect x="6" y="10" width="8" height="3" rx="1" fill="#fff" opacity="0.8" />
    </g>
  ),
  payments: (
    <g>
      <defs>
        <linearGradient id="payments-grad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#63E6A4" />
          <stop offset="100%" stopColor="#30D158" />
        </linearGradient>
        <linearGradient id="payments-shine" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* Credit card illustration */}
      <rect x="1" y="4" width="22" height="16" rx="3" fill="url(#payments-grad)" />
      <rect x="1" y="4" width="22" height="16" rx="3" fill="url(#payments-shine)" />
      <line x1="1" y1="10" x2="23" y2="10" stroke="#fff" strokeWidth="1" opacity="0.5" />
      {/* Card details */}
      <rect x="4" y="13" width="6" height="3" rx="1" fill="#fff" opacity="0.8" />
      <rect x="12" y="13" width="8" height="3" rx="1" fill="#fff" opacity="0.6" />
      {/* Chip */}
      <rect x="4" y="6" width="4" height="3" rx="1" fill="#fff" opacity="0.9" />
    </g>
  ),
  rewards: (
    <g>
      <defs>
        <linearGradient id="rewards-grad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#64E0F0" />
          <stop offset="100%" stopColor="#40C8E0" />
        </linearGradient>
        <linearGradient id="rewards-shine" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* Gift illustration */}
      <rect x="3" y="8" width="18" height="14" rx="2" fill="url(#rewards-grad)" />
      <rect x="3" y="8" width="18" height="14" rx="2" fill="url(#rewards-shine)" />
      {/* Gift details */}
      <rect x="3" y="8" width="18" height="4" rx="1" fill="#fff" opacity="0.3" />
      <line x1="12" y1="8" x2="12" y2="22" stroke="#fff" strokeWidth="2" />
      <line x1="3" y1="15" x2="21" y2="15" stroke="#fff" strokeWidth="1" opacity="0.5" />
      {/* Bow */}
      <path d="M12 8C10 8 8 6 8 4c0-2 2-2 2 0s2 2 2 4" fill="url(#rewards-grad)" />
      <path d="M12 8C14 8 16 6 16 4c0-2-2-2-2 0s-2 2-2 4" fill="url(#rewards-grad)" />
    </g>
  ),
  
  // Nex Market Icons
  market: (
    <g>
      <defs>
        <linearGradient id="market-grad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFCC00" />
          <stop offset="100%" stopColor="#FF9500" />
        </linearGradient>
        <linearGradient id="market-shine" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* Store illustration */}
      <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" fill="url(#market-grad)" />
      <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" fill="url(#market-shine)" />
      {/* Store details */}
      <rect x="9" y="14" width="6" height="8" rx="1" fill="#fff" opacity="0.9" />
      <rect x="4" y="12" width="4" height="6" rx="1" fill="#fff" opacity="0.7" />
      <rect x="16" y="12" width="4" height="6" rx="1" fill="#fff" opacity="0.7" />
      {/* Awning */}
      <rect x="2" y="8" width="20" height="3" rx="1" fill="#fff" opacity="0.5" />
    </g>
  ),
  deals: (
    <g>
      <defs>
        <linearGradient id="deals-grad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFB066" />
          <stop offset="100%" stopColor="#FF6B35" />
        </linearGradient>
        <linearGradient id="deals-shine" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* Price tag illustration */}
      <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" fill="url(#deals-grad)" />
      <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" fill="url(#deals-shine)" />
      {/* Tag hole */}
      <circle cx="7" cy="7" r="2" fill="#fff" />
      {/* Tag detail */}
      <line x1="9" y1="9" x2="15" y2="15" stroke="#fff" strokeWidth="1" opacity="0.6" />
    </g>
  ),
  food: (
    <g>
      <defs>
        <linearGradient id="food-grad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFE066" />
          <stop offset="100%" stopColor="#FFCC00" />
        </linearGradient>
        <linearGradient id="food-shine" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* Burger illustration */}
      <path d="M18 8h1a4 4 0 0 1 0 8h-1" fill="url(#food-grad)" />
      <path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z" fill="url(#food-grad)" />
      <path d="M18 8h1a4 4 0 0 1 0 8h-1" fill="url(#food-shine)" />
      <path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z" fill="url(#food-shine)" />
      {/* Burger details */}
      <line x1="4" y1="11" x2="20" y2="11" stroke="#fff" strokeWidth="1" opacity="0.5" />
      <circle cx="8" cy="14" r="1" fill="#fff" opacity="0.7" />
      <circle cx="12" cy="14" r="1" fill="#fff" opacity="0.7" />
      <circle cx="16" cy="14" r="1" fill="#fff" opacity="0.7" />
      {/* Sesame seeds */}
      <circle cx="10" cy="9" r="0.5" fill="#fff" opacity="0.8" />
      <circle cx="14" cy="9" r="0.5" fill="#fff" opacity="0.8" />
    </g>
  ),
  services: (
    <g>
      <defs>
        <linearGradient id="services-grad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#AEAEB2" />
          <stop offset="100%" stopColor="#8E8E93" />
        </linearGradient>
        <linearGradient id="services-shine" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* Gear/settings illustration */}
      <circle cx="12" cy="12" r="3" fill="url(#services-grad)" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" fill="url(#services-grad)" />
      {/* Shine overlay */}
      <circle cx="12" cy="12" r="3" fill="url(#services-shine)" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" fill="url(#services-shine)" />
    </g>
  ),
  rides: (
    <g>
      <defs>
        <linearGradient id="rides-grad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#96E4FF" />
          <stop offset="100%" stopColor="#64D2FF" />
        </linearGradient>
        <linearGradient id="rides-shine" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* Car illustration */}
      <path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2" fill="url(#rides-grad)" />
      <path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2" fill="url(#rides-shine)" />
      {/* Wheels */}
      <circle cx="7" cy="17" r="2" fill="url(#rides-grad)" />
      <circle cx="17" cy="17" r="2" fill="url(#rides-grad)" />
      {/* Car details */}
      <rect x="9" y="13" width="6" height="2" rx="1" fill="#fff" opacity="0.8" />
      <rect x="4" y="15" width="14" height="2" rx="1" fill="#fff" opacity="0.6" />
    </g>
  ),
  travel: (
    <g>
      <defs>
        <linearGradient id="travel-grad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#96D9FF" />
          <stop offset="100%" stopColor="#5AC8FA" />
        </linearGradient>
        <linearGradient id="travel-shine" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* Airplane illustration */}
      <path d="M17.8 19.2L16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z" fill="url(#travel-grad)" />
      <path d="M17.8 19.2L16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z" fill="url(#travel-shine)" />
      {/* Plane details */}
      <circle cx="12" cy="12" r="2" fill="#fff" opacity="0.8" />
      <path d="M8 8L6 6M16 8L18 6" stroke="#fff" strokeWidth="1" opacity="0.5" />
    </g>
  ),
  business: (
    <g>
      <defs>
        <linearGradient id="business-grad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#D780FF" />
          <stop offset="100%" stopColor="#BF5AF2" />
        </linearGradient>
        <linearGradient id="business-shine" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* Building illustration */}
      <rect x="2" y="7" width="20" height="14" rx="2" fill="url(#business-grad)" />
      <rect x="2" y="7" width="20" height="14" rx="2" fill="url(#business-shine)" />
      <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" fill="url(#business-grad)" />
      {/* Building details */}
      <rect x="4" y="10" width="4" height="4" rx="1" fill="#fff" opacity="0.8" />
      <rect x="10" y="10" width="4" height="4" rx="1" fill="#fff" opacity="0.8" />
      <rect x="16" y="10" width="4" height="4" rx="1" fill="#fff" opacity="0.8" />
      <rect x="4" y="16" width="4" height="4" rx="1" fill="#fff" opacity="0.8" />
      <rect x="10" y="16" width="4" height="4" rx="1" fill="#fff" opacity="0.8" />
      <rect x="16" y="16" width="4" height="4" rx="1" fill="#fff" opacity="0.8" />
    </g>
  ),
  
  // Nex Life Icons
  blood: (
    <g>
      <defs>
        <linearGradient id="blood-grad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FF6B60" />
          <stop offset="100%" stopColor="#FF453A" />
        </linearGradient>
        <linearGradient id="blood-shine" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* Blood drop illustration */}
      <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" fill="url(#blood-grad)" />
      <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" fill="url(#blood-shine)" />
      {/* Drop highlight */}
      <ellipse cx="10" cy="10" rx="2" ry="3" fill="#fff" opacity="0.5" />
      {/* Cross symbol */}
      <rect x="10" y="12" width="4" height="1.5" rx="0.75" fill="#fff" opacity="0.8" />
      <rect x="11" y="11" width="2" height="3" rx="1" fill="#fff" opacity="0.8" />
    </g>
  ),
  health: (
    <g>
      <defs>
        <linearGradient id="health-grad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#40C4FF" />
          <stop offset="100%" stopColor="#0A84FF" />
        </linearGradient>
        <linearGradient id="health-shine" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* Heart rate illustration */}
      <path d="M22 12h-4l-3 9L9 3l-3 9H2" fill="none" stroke="url(#health-grad)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M22 12h-4l-3 9L9 3l-3 9H2" fill="none" stroke="url(#health-shine)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" opacity="0.5" />
      {/* Heart symbol */}
      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" fill="url(#health-grad)" opacity="0.3" />
    </g>
  ),
  emergency: (
    <g>
      <defs>
        <linearGradient id="emergency-grad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FF9E97" />
          <stop offset="100%" stopColor="#FF6961" />
        </linearGradient>
        <linearGradient id="emergency-shine" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* Alert triangle illustration */}
      <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" fill="url(#emergency-grad)" />
      <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" fill="url(#emergency-shine)" />
      {/* Alert symbol */}
      <path d="M12 9v4" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
      <path d="M12 17h.01" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
      {/* Exclamation mark */}
      <circle cx="12" cy="12" r="1" fill="#fff" />
    </g>
  ),
  learn: (
    <g>
      <defs>
        <linearGradient id="learn-grad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFE066" />
          <stop offset="100%" stopColor="#FFD60A" />
        </linearGradient>
        <linearGradient id="learn-shine" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* Book illustration */}
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" stroke="url(#learn-grad)" strokeWidth="2" strokeLinecap="round" />
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" fill="url(#learn-grad)" />
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" fill="url(#learn-shine)" />
      {/* Book details */}
      <line x1="12" y1="6" x2="12" y2="18" stroke="#fff" strokeWidth="1" opacity="0.5" />
      <line x1="8" y1="9" x2="16" y2="9" stroke="#fff" strokeWidth="1" opacity="0.5" />
      <line x1="8" y1="13" x2="16" y2="13" stroke="#fff" strokeWidth="1" opacity="0.5" />
      {/* Graduation cap */}
      <path d="M12 2L2 7l10 5 10-5-10-5z" fill="#fff" opacity="0.9" />
      <path d="M2 17l10 5 10-5" stroke="#fff" strokeWidth="1" opacity="0.7" />
      <path d="M2 12l10 5 10-5" stroke="#fff" strokeWidth="1" opacity="0.7" />
    </g>
  ),
  ai: (
    <g>
      <defs>
        <linearGradient id="ai-grad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#D780FF" />
          <stop offset="100%" stopColor="#BF5AF2" />
        </linearGradient>
        <linearGradient id="ai-shine" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* Robot illustration */}
      <rect x="4" y="8" width="16" height="12" rx="2" fill="url(#ai-grad)" />
      <rect x="4" y="8" width="16" height="12" rx="2" fill="url(#ai-shine)" />
      <path d="M12 8V4" stroke="url(#ai-grad)" strokeWidth="2" strokeLinecap="round" />
      {/* Robot face */}
      <circle cx="9" cy="14" r="1.5" fill="#fff" />
      <circle cx="15" cy="14" r="1.5" fill="#fff" />
      <path d="M9 18h6" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" />
      {/* Antenna */}
      <circle cx="12" cy="3" r="1" fill="#fff" />
      {/* Side details */}
      <path d="M2 13v2" stroke="url(#ai-grad)" strokeWidth="2" strokeLinecap="round" />
      <path d="M22 13v2" stroke="url(#ai-grad)" strokeWidth="2" strokeLinecap="round" />
    </g>
  ),
  family: (
    <g>
      <defs>
        <linearGradient id="family-grad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FF6B8A" />
          <stop offset="100%" stopColor="#FF375F" />
        </linearGradient>
        <linearGradient id="family-shine" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* Family tree illustration */}
      <circle cx="12" cy="6" r="3" fill="url(#family-grad)" />
      <path d="M5 18c0-3.5 3-6.5 7-6.5s7 3 7 6.5" fill="url(#family-grad)" />
      <circle cx="18" cy="4" r="2" fill="url(#family-grad)" opacity="0.8" />
      <path d="M16 16a5 5 0 0 1 5-5" fill="url(#family-grad)" opacity="0.8" />
      {/* Shine overlay */}
      <circle cx="12" cy="6" r="3" fill="url(#family-shine)" />
      <path d="M5 18c0-3.5 3-6.5 7-6.5s7 3 7 6.5" fill="url(#family-shine)" />
      {/* Family connections */}
      <path d="M12 9v3M12 12l-3 3M12 12l3 3" stroke="#fff" strokeWidth="1" opacity="0.7" />
    </g>
  ),
  miniapps: (
    <g>
      <defs>
        <linearGradient id="miniapps-grad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#96E4FF" />
          <stop offset="100%" stopColor="#64D2FF" />
        </linearGradient>
        <linearGradient id="miniapps-shine" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* App grid illustration */}
      <rect x="3" y="3" width="7" height="7" rx="1.5" fill="url(#miniapps-grad)" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" fill="url(#miniapps-grad)" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" fill="url(#miniapps-grad)" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" fill="url(#miniapps-grad)" />
      {/* Shine overlay */}
      <rect x="3" y="3" width="7" height="7" rx="1.5" fill="url(#miniapps-shine)" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" fill="url(#miniapps-shine)" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" fill="url(#miniapps-shine)" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" fill="url(#miniapps-shine)" />
      {/* App details */}
      <circle cx="6.5" cy="6.5" r="1" fill="#fff" opacity="0.8" />
      <circle cx="17.5" cy="6.5" r="1" fill="#fff" opacity="0.8" />
      <circle cx="17.5" cy="17.5" r="1" fill="#fff" opacity="0.8" />
      <circle cx="6.5" cy="17.5" r="1" fill="#fff" opacity="0.8" />
    </g>
  ),
  vault: (
    <g>
      <defs>
        <linearGradient id="vault-grad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#C7C7CC" />
          <stop offset="100%" stopColor="#AEAEB2" />
        </linearGradient>
        <linearGradient id="vault-shine" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* Safe/vault illustration */}
      <rect x="3" y="11" width="18" height="11" rx="2" fill="url(#vault-grad)" />
      <rect x="3" y="11" width="18" height="11" rx="2" fill="url(#vault-shine)" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" fill="none" stroke="url(#vault-grad)" strokeWidth="2" strokeLinecap="round" />
      {/* Vault details */}
      <circle cx="12" cy="16" r="3" fill="#fff" opacity="0.8" />
      <rect x="11" y="16" width="2" height="4" rx="1" fill="#fff" opacity="0.9" />
      {/* Lock indicator */}
      <circle cx="12" cy="16" r="1" fill="url(#vault-grad)" />
      {/* Shine overlay */}
      <rect x="3" y="11" width="18" height="11" rx="2" fill="url(#vault-shine)" />
    </g>
  ),
};

export function PremiumIcon({ name, size = 44, className, style }: PremiumIconProps) {
  const colors = MODULE_COLORS[name];
  const icon = APP_ICONS[name];
  
  if (!colors || !icon) {
    // Fallback to simple placeholder
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        className={className}
        style={style}
        aria-hidden
      >
        <circle cx="12" cy="12" r="10" fill="#94a3b8" />
        <text x="12" y="16" textAnchor="middle" fill="#fff" fontSize="12">?</text>
      </svg>
    );
  }
  
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      style={style}
      aria-hidden
    >
      <defs>
        <linearGradient id={`app-icon-grad-${name}`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={colors.primary} />
          <stop offset="50%" stopColor={colors.secondary} />
          <stop offset="100%" stopColor={colors.tertiary} />
        </linearGradient>
        <linearGradient id={`app-icon-shine-${name}`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.4" />
          <stop offset="50%" stopColor="#fff" stopOpacity="0.1" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <filter id={`app-icon-shadow-${name}`}>
          <feDropShadow dx="0" dy="2" stdDeviation="2" floodOpacity="0.2" />
        </filter>
      </defs>
      
      {/* App icon background - rounded square with gradient */}
      <rect
        x="1"
        y="1"
        width="22"
        height="22"
        rx="5"
        fill={`url(#app-icon-grad-${name})`}
        filter={`url(#app-icon-shadow-${name})`}
      />
      
      {/* Subtle shine overlay */}
      <rect
        x="1"
        y="1"
        width="22"
        height="22"
        rx="5"
        fill={`url(#app-icon-shine-${name})`}
      />
      
      {/* Icon content */}
      <g transform="translate(2, 2)">
        {icon}
      </g>
    </svg>
  );
}

export default PremiumIcon;
