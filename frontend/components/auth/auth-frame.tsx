import type { ReactNode } from 'react'
import { BrandLockup } from '@/components/shell/brand'
import { Login3DBackground } from './login-3d-bg'

export function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#e7f0f8] p-3 sm:p-6 lg:p-10">
      <div className="animate-card-enter grid w-full max-w-6xl overflow-hidden rounded-2xl border border-border/80 bg-card shadow-[0_24px_64px_-16px_rgba(16,45,80,0.22)] lg:min-h-[620px] lg:grid-cols-[1.12fr_1fr]">
        <div className="relative hidden overflow-hidden bg-[#07182d] lg:block">
          <Login3DBackground />
          <div className="relative z-10 flex h-full flex-col p-9">
            <BrandLockup />
            <div className="animate-slide-up my-auto flex max-w-lg flex-col gap-4 pb-12">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky">Perumda Air Minum Tirta Hita Buleleng</p>
              <h1 className="text-balance text-3xl font-semibold leading-tight text-primary-foreground xl:text-4xl">
                Kelola risiko secara terstruktur, dari identifikasi hingga konsolidasi.
              </h1>
              <p className="text-pretty text-sm leading-relaxed text-primary-foreground/80">
                SIMARI THB membantu setiap divisi menyusun risk register, menilai risiko dengan matriks resmi 5×5, menyusun rencana perlakuan, dan memantau pengendalian secara terpadu.
              </p>
            </div>
          </div>
        </div>
        <div className="flex flex-col bg-card">
          <div className="bg-brand-gradient px-6 py-5 text-primary-foreground lg:hidden">
            <BrandLockup />
            <p className="mt-3 text-xs leading-relaxed text-primary-foreground/85">
              Sistem Informasi Manajemen Risiko · Perumda Air Minum Tirta Hita Buleleng
            </p>
          </div>
          <div className="flex flex-1 items-center justify-center px-5 py-8 sm:px-10 sm:py-10">
            <div className="animate-slide-up flex w-full max-w-md flex-col gap-7">
              {children}
              <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
                © 2026 Perumda Air Minum Tirta Hita Buleleng · SIMARI THB
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
