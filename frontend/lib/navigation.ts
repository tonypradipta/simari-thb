import {
  Activity,
  BarChart3,
  Building2,
  CalendarRange,
  ClipboardCheck,
  Database,
  FileStack,
  FileText,
  FolderOpen,
  GitMerge,
  Grid3x3,
  History,
  LayoutDashboard,
  ListChecks,
  type LucideIcon,
  Scale,
  Search,
  Settings,
  ShieldCheck,
  Target,
  UserCircle,
  Users,
} from 'lucide-react'
import type { Role } from './types'

export interface NavItem {
  label: string
  href: string
  icon: LucideIcon
}

export interface NavGroup {
  label: string
  items: NavItem[]
}

export const USER_NAV: NavGroup[] = [
  { label: 'Ringkasan', items: [{ label: 'Dashboard', href: '/unit/dashboard', icon: LayoutDashboard }] },
  {
    label: 'Identifikasi & Penilaian',
    items: [
      { label: 'Konteks Manajemen Risiko', href: '/unit/konteks', icon: Target },
      { label: 'Risk Register', href: '/unit/risk-register', icon: ListChecks },
      { label: 'Root Cause Analysis', href: '/unit/rca', icon: Search },
      { label: 'Analisis Risiko', href: '/unit/analisis', icon: BarChart3 },
      { label: 'Evaluasi Risiko', href: '/unit/evaluasi', icon: Scale },
    ],
  },
  {
    label: 'Perlakuan & Pemantauan',
    items: [
      { label: 'Rencana Perlakuan Risiko', href: '/unit/rtp', icon: ShieldCheck },
      { label: 'Monitoring Pengendalian', href: '/unit/monitoring', icon: Activity },
      { label: 'Peta Risiko', href: '/unit/peta-risiko', icon: Grid3x3 },
    ],
  },
  {
    label: 'Pelaporan',
    items: [
      { label: 'Laporan Divisi', href: '/unit/laporan', icon: FileText },
      { label: 'Profil Pengguna', href: '/profil', icon: UserCircle },
    ],
  },
]

export const ADMIN_NAV: NavGroup[] = [
  { label: 'Ringkasan', items: [{ label: 'Dashboard Perusahaan', href: '/admin/dashboard', icon: LayoutDashboard }] },
  {
    label: 'Administrasi',
    items: [
      { label: 'Manajemen Organisasi', href: '/admin/organisasi', icon: Building2 },
      { label: 'Manajemen Pengguna', href: '/admin/pengguna', icon: Users },
      { label: 'Periode Manajemen Risiko', href: '/admin/periode', icon: CalendarRange },
      { label: 'Master Data Risiko', href: '/admin/master-data', icon: Database },
    ],
  },
  {
    label: 'Pengawasan',
    items: [
      { label: 'Seluruh Risk Register', href: '/admin/risk-register', icon: ListChecks },
      { label: 'Pemeriksaan Laporan', href: '/admin/pemeriksaan', icon: ClipboardCheck },
      { label: 'Monitoring Pengendalian', href: '/admin/monitoring', icon: Activity },
      { label: 'Peta Risiko Perusahaan', href: '/admin/peta-risiko', icon: Grid3x3 },
    ],
  },
  {
    label: 'Pelaporan & Tata Kelola',
    items: [
      { label: 'Konsolidasi Laporan', href: '/admin/konsolidasi', icon: GitMerge },
      { label: 'Manajemen Dokumen', href: '/admin/dokumen', icon: FolderOpen },
      { label: 'Audit Trail', href: '/admin/audit-trail', icon: History },
      { label: 'Pengaturan Sistem', href: '/admin/pengaturan', icon: Settings },
    ],
  },
]

export const EXTRA_CRUMBS: Record<string, string> = {
  '/notifikasi': 'Notifikasi',
  '/profil': 'Profil Pengguna',
  '/unit/risk-register/baru': 'Tambah Risiko',
  '/unit/analisis/fgd': 'Penilaian FGD',
}

export function navFor(role: Role) {
  return role === 'superadmin' ? ADMIN_NAV : USER_NAV
}

export function homeFor(role: Role) {
  return role === 'superadmin' ? '/admin/dashboard' : '/unit/dashboard'
}

export const FILE_ICON = FileStack
