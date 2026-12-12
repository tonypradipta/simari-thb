'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { Eye, EyeOff, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { Field } from '@/components/shared/page-header'
import { homeFor } from '@/lib/navigation'
import { useStore } from '@/lib/store'
import { AuthFrame } from './auth-frame'

export function LoginView() {
  const { login } = useStore()
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({})
  const [loading, setLoading] = useState(false)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const next: typeof errors = {}
    if (!/^\S+@\S+\.\S+$/.test(email)) next.email = 'Masukkan alamat email yang valid.'
    if (password.length < 6) next.password = 'Kata sandi minimal 6 karakter.'
    if (Object.keys(next).length) return setErrors(next)

    setErrors({})
    setLoading(true)
    const res = await login(email.trim(), password)
    setLoading(false)
    if (!res.ok || !res.user) {
      setErrors({ form: res.message ?? 'Email atau kata sandi tidak sesuai.' })
      return
    }
    toast.success(`Selamat datang, ${res.user.name}`)
    router.push(homeFor(res.user.role))
  }

  return (
    <AuthFrame>
      <div className="flex flex-col gap-1.5">
        <h2 className="text-4xl font-semibold text-foreground">Masuk</h2>
        <p className="text-balance text-base leading-relaxed text-muted-foreground">Gunakan email dan kata sandi akun divisi Anda.</p>
      </div>

      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5 [&_label]:text-sm">
        {errors.form && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-sm text-destructive">{errors.form}</p>}
        <Field label="Email" htmlFor="email" error={errors.email}>
          <Input id="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nama@thb.id" aria-invalid={!!errors.email} className="h-13 bg-card px-4 text-base md:text-base" />
        </Field>
        <Field label="Kata Sandi" htmlFor="password" error={errors.password}>
          <div className="relative">
            <Input id="password" type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" aria-invalid={!!errors.password} className="h-13 bg-card px-4 pr-12 text-base md:text-base" />
            <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground" aria-label={show ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}>
              {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </Field>
        <div className="flex items-center justify-between">
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <Checkbox /> Ingat saya
          </label>
          <Link href="/lupa-password" className="text-sm font-medium text-brand hover:underline">Lupa kata sandi?</Link>
        </div>
        <Button type="submit" disabled={loading} className="h-13 bg-brand-gradient text-base">
          {loading && <Loader2 className="animate-spin" />} Masuk
        </Button>
      </form>
    </AuthFrame>
  )
}
