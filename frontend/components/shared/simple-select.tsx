'use client'

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'

export interface Option {
  value: string
  label: string
}

export function SimpleSelect({
  value,
  onChange,
  options,
  placeholder = 'Pilih...',
  className,
  id,
  disabled,
  ariaLabel,
  size = 'default',
}: {
  value: string
  onChange: (v: string) => void
  options: (Option | string)[]
  placeholder?: string
  className?: string
  id?: string
  disabled?: boolean
  ariaLabel?: string
  size?: 'sm' | 'default'
}) {
  const items = options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o))
  return (
    <Select items={items} value={value || null} onValueChange={(v) => onChange((v as string) ?? '')} disabled={disabled}>
      <SelectTrigger id={id} size={size} aria-label={ariaLabel} className={cn('w-full min-w-0 bg-card', className)}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {items.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
