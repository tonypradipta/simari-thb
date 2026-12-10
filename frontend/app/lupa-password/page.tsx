'use client'

import Link from 'next/link'
import { ArrowLeft, Building2, Phone } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AuthFrame } from '@/components/auth/auth-frame'

const LITBANG_CONTACT = {
  unit: 'Bagian Penelitian & Pengembangan (Litbang)',
  phone: '0812-3456-7890',
  officePhone: '(0362) 21406',
}

export default function ForgotPasswordPage() {
  return (
    <AuthFrame>
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <span className="flex size-12 items-center justify-center rounded-full bg-accent text-brand">
            <Phone className="size-6" aria-hidden />
          </span>
          <h2 className="text-2xl font-semibold tracking-tight">Lupa kata sandi</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Untuk melakukan pengaturan ulang kata sandi akun, silakan menghubungi <strong className="text-foreground">Bagian Litbang</strong>.
          </p>
        </div>

        <div className="flex flex-col gap-3 rounded-xl border bg-muted/40 p-4 text-sm">
          <div className="flex items-start gap-2.5">
            <Building2 className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
            <div className="flex flex-col gap-0.5">
              <span className="text-xs font-medium text-muted-foreground">Unit Pengelola</span>
              <span className="font-semibold text-foreground">{LITBANG_CONTACT.unit}</span>
            </div>
          </div>
          <div className="flex items-start gap-2.5 border-t pt-3">
            <Phone className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
            <div className="flex flex-col gap-0.5">
              <span className="text-xs font-medium text-muted-foreground">Nomor Telepon Litbang</span>
              <a
                href={`tel:${LITBANG_CONTACT.phone.replace(/[^+\d]/g, '')}`}
                className="text-base font-bold tabular-nums text-brand hover:underline"
              >
                {LITBANG_CONTACT.phone}
              </a>
              <span className="text-xs text-muted-foreground">Kantor: {LITBANG_CONTACT.officePhone}</span>
            </div>
          </div>
        </div>

        <Button render={<Link href="/login" />} variant="outline" className="h-10">
          <ArrowLeft /> Kembali ke halaman masuk
        </Button>
      </div>
    </AuthFrame>
  )
}
