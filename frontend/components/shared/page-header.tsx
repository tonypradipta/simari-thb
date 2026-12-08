import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
      <div className="flex flex-col gap-1">
        <h1 className="text-balance text-xl font-semibold tracking-tight text-foreground sm:text-2xl">{title}</h1>
        {description && <p className="text-pretty text-xs leading-relaxed text-muted-foreground sm:text-sm">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Panel({ title, description, actions, children, className, bodyClassName }: { title?: ReactNode; description?: string; actions?: ReactNode; children: ReactNode; className?: string; bodyClassName?: string }) {
  return (
    <section className={cn('animate-card-enter flex flex-col rounded-xl border bg-card shadow-[0_1px_2px_rgba(16,45,80,0.04)] transition-shadow duration-200', className)}>
      {(title || actions) && (
        <header className="flex flex-wrap items-start justify-between gap-2 border-b px-4 py-3 sm:px-5 sm:py-3.5">
          <div className="flex min-w-0 flex-col gap-0.5">
            {title && <h2 className="text-sm font-semibold text-foreground">{title}</h2>}
            {description && <p className="text-xs text-muted-foreground">{description}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={cn('p-4 sm:p-5', bodyClassName)}>{children}</div>
    </section>
  )
}

export function StatCard({ label, value, hint, icon: Icon, tone = 'default', className }: { label: string; value: ReactNode; hint?: string; icon?: LucideIcon; tone?: 'default' | 'brand' | 'st' | 't' | 's' | 'r' | 'sr'; className?: string }) {
  const dot: Record<string, string> = { st: 'bg-risk-st', t: 'bg-risk-t', s: 'bg-risk-s', r: 'bg-risk-r', sr: 'bg-risk-sr' }
  if (tone === 'brand') {
    return (
      <div className={cn('card-interactive flex flex-col gap-2.5 rounded-xl bg-brand-gradient p-3.5 text-primary-foreground shadow-sm sm:gap-3 sm:p-4', className)}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-primary-foreground/80">{label}</span>
          {Icon && <Icon className="size-4 shrink-0 text-sky" aria-hidden />}
        </div>
        <span className="text-xl font-semibold tabular-nums sm:text-2xl">{value}</span>
        {hint && <span className="text-[11px] text-primary-foreground/70">{hint}</span>}
      </div>
    )
  }
  return (
    <div className={cn('card-interactive flex flex-col gap-2.5 rounded-xl border bg-card p-3.5 shadow-[0_1px_2px_rgba(16,45,80,0.04)] sm:gap-3 sm:p-4', className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
          {dot[tone] && <span aria-hidden className={cn('size-2 shrink-0 rounded-full', dot[tone])} />}
          <span className="truncate">{label}</span>
        </span>
        {Icon && <Icon className="size-4 shrink-0 text-brand-2" aria-hidden />}
      </div>
      <span className="text-xl font-semibold tabular-nums text-foreground sm:text-2xl">{value}</span>
      {hint && <span className="text-[11px] text-muted-foreground">{hint}</span>}
    </div>
  )
}

export function EmptyState({ icon: Icon, title, description, action }: { icon: LucideIcon; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="animate-card-enter flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed bg-card/60 px-6 py-10 text-center sm:py-12">
      <span className="flex size-11 items-center justify-center rounded-full bg-accent text-brand">
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="flex flex-col gap-1">
        <p className="text-sm font-semibold text-foreground">{title}</p>
        {description && <p className="max-w-sm text-pretty text-xs leading-relaxed text-muted-foreground">{description}</p>}
      </div>
      {action}
    </div>
  )
}

export function Field({ label, htmlFor, hint, error, required, children, className }: { label: string; htmlFor?: string; hint?: string; error?: string; required?: boolean; children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={htmlFor} className="text-xs font-medium text-foreground">
        {label}
        {required && <span className="text-destructive"> *</span>}
      </label>
      {children}
      {error ? <p className="text-[11px] text-destructive">{error}</p> : hint ? <p className="text-[11px] text-muted-foreground">{hint}</p> : null}
    </div>
  )
}

export function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-[11px] font-medium uppercase tracking-wide text-subtle">{label}</dt>
      <dd className="text-sm leading-relaxed text-foreground">{children || '-'}</dd>
    </div>
  )
}
