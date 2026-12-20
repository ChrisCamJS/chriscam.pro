// src/utils/icons.jsx
import {
  Search,
  LayoutTemplate,
  Briefcase,
  ArrowRightLeft,
  Cpu,
  ShoppingCart,
  Database,
  MonitorSmartphone,
  Wrench,
  Rocket,
  Globe,
  Code2,
  Palette,
  Zap,
  Shield,
  Link2,
} from 'lucide-react';
import {
  FaGithub,
  FaYoutube,
  FaLinkedin,
  FaUpwork,
  FaInstagram,
  FaFacebook,
  FaXTwitter,
  FaTiktok,
  FaDiscord,
  FaDribbble,
  FaBehance,
} from 'react-icons/fa6';

// eslint-disable-next-line react-refresh/only-export-components
export const SERVICE_ICON_OPTIONS = [
  'Search',
  'LayoutTemplate',
  'Briefcase',
  'ArrowRightLeft',
  'Cpu',
  'ShoppingCart',
  'Database',
  'MonitorSmartphone',
  'Wrench',
  'Rocket',
  'Globe',
  'Code2',
  'Palette',
  'Zap',
  'Shield',
];

const SERVICE_ICONS = {
  Search,
  LayoutTemplate,
  Briefcase,
  ArrowRightLeft,
  Cpu,
  ShoppingCart,
  Database,
  MonitorSmartphone,
  Wrench,
  Rocket,
  Globe,
  Code2,
  Palette,
  Zap,
  Shield,
};

export function ServiceIcon({ name, className = 'w-8 h-8 text-primary' }) {
  const Icon = SERVICE_ICONS[name] || LayoutTemplate;
  return <Icon className={className} />;
}

// eslint-disable-next-line react-refresh/only-export-components
export const SOCIAL_ICON_OPTIONS = [
  { key: 'github', label: 'GitHub' },
  { key: 'youtube', label: 'YouTube' },
  { key: 'linkedin', label: 'LinkedIn' },
  { key: 'upwork', label: 'Upwork' },
  { key: 'instagram', label: 'Instagram' },
  { key: 'facebook', label: 'Facebook' },
  { key: 'x', label: 'X / Twitter' },
  { key: 'tiktok', label: 'TikTok' },
  { key: 'discord', label: 'Discord' },
  { key: 'dribbble', label: 'Dribbble' },
  { key: 'behance', label: 'Behance' },
  { key: 'link', label: 'Website / Other' },
];

const SOCIAL_ICONS = {
  github: FaGithub,
  youtube: FaYoutube,
  linkedin: FaLinkedin,
  upwork: FaUpwork,
  instagram: FaInstagram,
  facebook: FaFacebook,
  x: FaXTwitter,
  twitter: FaXTwitter,
  tiktok: FaTiktok,
  discord: FaDiscord,
  dribbble: FaDribbble,
  behance: FaBehance,
};

export function SocialIcon({ iconKey, className = 'w-6 h-6' }) {
  const key = (iconKey || '').toLowerCase();
  const Icon = SOCIAL_ICONS[key] || Link2;
  return <Icon className={className} />;
}
