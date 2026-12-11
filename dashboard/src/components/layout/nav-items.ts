import {
  Briefcase,
  Crown,
  FileCheck2,
  FilePenLine,
  LayoutDashboard,
  Newspaper,
  ScanSearch,
  Settings,
  User,
} from 'lucide-react';

export const NAV_ITEMS = [
  { label: 'Overview', href: '/app', icon: LayoutDashboard },
  { label: 'Check a job', href: '/app/check', icon: ScanSearch },
  { label: 'Fresh jobs', href: '/app/jobs', icon: Newspaper },
  { label: 'Applications', href: '/app/applications', icon: Briefcase },
  // Parked until mock interviews launch:
  // { label: 'Practice interview', href: '/app/interview', icon: Mic },
  { label: 'Resume editor', href: '/app/resume', icon: FilePenLine },
  { label: 'ATS check', href: '/app/ats', icon: FileCheck2 },
  { label: 'Profile', href: '/app/profile', icon: User },
  { label: 'Plan & invites', href: '/app/plan', icon: Crown },
  { label: 'Settings', href: '/app/settings', icon: Settings },
] as const;
