'use client'

import { useState, type ReactElement } from 'react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Textarea } from '@/components/ui/textarea'

export function ConfirmDialog({
  trigger,
  title,
  description,
  confirmLabel = 'Lanjutkan',
  destructive,
  requireReason,
  onConfirm,
  open: controlledOpen,
  onOpenChange,
}: {
  trigger?: ReactElement
  title: string
  description: string
  confirmLabel?: string
  destructive?: boolean
  requireReason?: boolean
  onConfirm: (reason: string) => void
  open?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  const [innerOpen, setInnerOpen] = useState(false)
  const open = controlledOpen ?? innerOpen
  const setOpen = (o: boolean) => {
    setInnerOpen(o)
    onOpenChange?.(o)
  }
  const [reason, setReason] = useState('')
  return (
    <AlertDialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setReason('') }}>
      {trigger && <AlertDialogTrigger render={trigger} />}
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {requireReason && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="confirm-reason" className="text-xs font-medium">Alasan (wajib)</label>
            <Textarea id="confirm-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Tuliskan alasan tindakan ini..." />
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Batal</AlertDialogCancel>
          <AlertDialogAction
            variant={destructive ? 'destructive' : 'default'}
            disabled={requireReason && reason.trim().length < 5}
            onClick={() => {
              onConfirm(reason.trim())
              setOpen(false)
              setReason('')
            }}
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
