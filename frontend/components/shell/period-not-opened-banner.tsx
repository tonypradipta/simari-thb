'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { CalendarX2, LockOpen } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { isYearNotOpened } from '@/lib/recap'
import { useStore } from '@/lib/store'

/** Pemberitahuan besar di dashboard dan semua halaman data selama periode tahun terpilih belum dibuka Super Admin. */
export function PeriodNotOpenedBanner() {
  const { user, year, periods } = useStore()
  const pathname = usePathname()
  const isAdmin = user?.role === 'superadmin'

  // Profil dan notifikasi tidak terkait periode; halaman Periode sudah punya panelnya sendiri.
  const relevant = isAdmin ? pathname.startsWith('/admin/') && !pathname.startsWith('/admin/periode') : pathname.startsWith('/unit/')
  if (!user || !relevant || !isYearNotOpened(periods, year)) return null

  return (
    <div
      role="status"
      className="no-print mb-6 flex flex-col gap-4 rounded-2xl border-2 border-action bg-action/15 p-5 sm:flex-row sm:items-center sm:p-6"
    >
      <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-navy text-white">
        <CalendarX2 className="size-7" aria-hidden />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="font-heading text-lg font-bold text-navy sm:text-xl">Periode {year} belum dibuka</p>
        <p className="text-sm leading-relaxed text-navy-2">
          {isAdmin
            ? 'Divisi belum dapat mengisi data manajemen risiko sampai Anda membuka periode ini.'
            : 'Data manajemen risiko belum dapat diisi. Anda akan menerima notifikasi setelah Super Admin membuka periode ini.'}
        </p>
      </div>
      {isAdmin && (
        <Button size="lg" className="shrink-0 self-start bg-navy! bg-none! text-white sm:self-center" render={<Link href="/admin/periode" />}>
          <LockOpen /> Buka Periode
        </Button>
      )}
    </div>
  )
}
