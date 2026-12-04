'use client'

import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { ArrowLeft, MailCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/shared/page-header'
import { AuthFrame } from '@/components/auth/auth-frame'
import { ApiError, simariApi } from '@/lib/services/api'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const [loading, setLoading] = useState(false)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError('Masukkan alamat email yang valid.')
    setLoading(true)
    try {
      await simariApi.forgotPassword(email.trim())
      setSent(true)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal memproses permintaan.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthFrame>
      {sent ? (
        <div className="flex flex-col gap-4">
          <span className="flex size-12 items-center justify-center rounded-full bg-accent text-brand">
            <MailCheck className="size-6" aria-hidden />
          </span>
          <h2 className="text-2xl font-semibold tracking-tight">Periksa email Anda</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Jika email <strong className="text-foreground">{email}</strong> terdaftar, tautan untuk mengatur ulang kata sandi akan dikirim oleh sistem.
          </p>
          <Button render={<Link href="/login" />} variant="outline"><ArrowLeft /> Kembali ke halaman masuk</Button>
        </div>
      ) : (
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
          <div className="flex flex-col gap-1.5">
            <h2 className="text-2xl font-semibold tracking-tight">Lupa kata sandi</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">Masukkan email akun Anda untuk menerima tautan pengaturan ulang kata sandi.</p>
          </div>
          <Field label="Email" htmlFor="email" error={error}>
            <Input id="email" type="email" value={email} onChange={(e) => { setEmail(e.target.value); setError('') }} className="h-10 bg-card" aria-invalid={!!error} />
          </Field>
          <Button type="submit" disabled={loading} className="h-10 bg-brand-gradient">Kirim tautan</Button>
          <Link href="/login" className="flex items-center justify-center gap-1.5 text-xs font-medium text-brand hover:underline">
            <ArrowLeft className="size-3.5" /> Kembali ke halaman masuk
          </Link>
        </form>
      )}
    </AuthFrame>
  )
}
