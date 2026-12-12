import type { ReactNode } from 'react'
import { BrandLockup } from '@/components/shell/brand'
import { Login3DBackground } from './login-3d-bg'

export function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-card lg:grid lg:grid-cols-[1.45fr_1fr]">
      <div className="relative h-72 shrink-0 overflow-hidden bg-[#08203c] sm:h-80 lg:sticky lg:top-0 lg:h-dvh">
        <Login3DBackground />
        <div className="relative z-10 flex flex-col gap-8 p-5 sm:p-8 lg:p-10 xl:p-12">
          <div data-scene-avoid className="w-fit">
            <BrandLockup />
          </div>
          <div data-scene-avoid className="animate-slide-up hidden w-fit max-w-3xl flex-col gap-4 lg:flex">
            <h1 className="text-balance text-4xl font-semibold leading-[1.12] text-primary-foreground xl:text-5xl 2xl:text-[3.5rem]">
              Kelola risiko, dari identifikasi hingga konsolidasi.
            </h1>
            <p className="max-w-xl text-pretty text-base leading-relaxed 2xl:text-lg text-primary-foreground/80">
              Sistem Informasi Manajemen Risiko Perumda Air Minum Tirta Hita Buleleng.
            </p>
          </div>
        </div>
      </div>

      <div className="relative z-10 -mt-6 flex flex-1 flex-col rounded-t-3xl bg-card px-5 pb-6 pt-9 sm:px-10 lg:mt-0 lg:rounded-none lg:px-12 lg:pt-6">
        <div className="animate-slide-up m-auto flex w-full max-w-md flex-col gap-8">{children}</div>
        <p className="mt-8 text-balance text-center text-xs sm:text-sm leading-relaxed text-muted-foreground">
          © 2026 Perumda Air Minum Tirta Hita Buleleng · SIMARI THB
        </p>
      </div>
    </div>
  )
}
