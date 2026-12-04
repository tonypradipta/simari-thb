import Image from 'next/image'
import { cn } from '@/lib/utils'

export function BrandMark({ className, tone = 'dark' }: { className?: string; tone?: 'dark' | 'light' }) {
  return (
    <span
      className={cn(
        'relative flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white p-1 shadow-sm',
        tone === 'light' && 'border border-border/70',
        className,
      )}
    >
      <Image
        src="/images/logo-thb.png"
        alt="Logo Perumda Air Minum Tirta Hita Buleleng"
        width={36}
        height={36}
        className="size-full object-contain"
        priority
      />
    </span>
  )
}

export function BrandLockup({ collapsed, tone = 'dark' }: { collapsed?: boolean; tone?: 'dark' | 'light' }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <BrandMark tone={tone} />
      {!collapsed && (
        <span className={cn('text-base font-bold tracking-tight', tone === 'dark' ? 'text-primary-foreground' : 'text-navy')}>
          SIMARI <span className={tone === 'dark' ? 'text-sky' : 'text-brand'}>THB</span>
        </span>
      )}
    </div>
  )
}
