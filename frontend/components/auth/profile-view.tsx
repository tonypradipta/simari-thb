'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { Building2, KeyRound, Loader2, Save, ShieldCheck, UserCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field, InfoRow, PageHeader, Panel } from '@/components/shared/page-header'
import { simariApi } from '@/lib/api'
import { formatDateTime } from '@/lib/format'
import { useOrgName, useStore } from '@/lib/store'
import type { AuditLog } from '@/lib/types'

export function ProfileView() {
  const { ready, user, orgs, scopeOrgIds, updateProfile, changePassword } = useStore()
  const orgName = useOrgName()

  const [name, setName] = useState('')
  const [position, setPosition] = useState('')
  const [nip, setNip] = useState('')
  const [phone, setPhone] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [pwError, setPwError] = useState('')
  const [savingPw, setSavingPw] = useState(false)
  const [myLogs, setMyLogs] = useState<AuditLog[]>([])

  useEffect(() => {
    if (user) {
      setName(user.name)
      setPosition(user.position)
      setNip(user.nip)
      setPhone(user.phone)
    }
  }, [user])

  // Dimuat ulang setelah profil berubah karena perubahannya ikut tercatat.
  useEffect(() => {
    if (!user) return
    let active = true
    simariApi
      .auditLogs('?mine=1&limit=8')
      .then((res) => {
        if (active) setMyLogs(res.data)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [user])

  if (!ready || !user) return null

  const userOrg = orgs.find((o) => o.id === user.orgId)
  const scopedOrgs = orgs.filter((o) => scopeOrgIds.includes(o.id))
  const initials = user.name
    .split(' ')
    .slice(0, 2)
    .map((s) => s[0])
    .join('')

  const handleProfileSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      toast.error('Nama lengkap wajib diisi')
      return
    }
    setSavingProfile(true)
    try {
      await updateProfile({ name: name.trim(), position: position.trim(), nip: nip.trim(), phone: phone.trim() })
      toast.success('Profil pengguna berhasil diperbarui')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memperbarui profil')
    } finally {
      setSavingProfile(false)
    }
  }

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setPwError('')
    if (!currentPassword) return setPwError('Masukkan kata sandi saat ini.')
    if (newPassword.length < 6) return setPwError('Kata sandi baru minimal 6 karakter.')
    if (newPassword !== confirmPassword) return setPwError('Konfirmasi kata sandi baru tidak cocok.')

    setSavingPw(true)
    try {
      await changePassword(currentPassword, newPassword, confirmPassword)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      toast.success('Kata sandi berhasil diperbarui')
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Gagal memperbarui kata sandi')
    } finally {
      setSavingPw(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Profil Pengguna"
        description="Informasi akun, divisi, cakupan akses, dan keamanan kata sandi"
      />

      <div className="flex flex-col gap-4 rounded-xl bg-brand-gradient p-5 text-primary-foreground md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-primary-foreground/15 text-lg font-bold text-primary-foreground">
            {initials}
          </span>
          <div className="flex flex-col gap-0.5">
            <h2 className="text-lg font-semibold leading-tight">{user.name}</h2>
            <p className="text-xs text-primary-foreground/80">{user.position || '-'}</p>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1 rounded-full bg-primary-foreground/15 px-2.5 py-0.5 font-medium">
                <ShieldCheck className="size-3" aria-hidden />
                {user.role === 'superadmin' ? 'Super Admin' : 'User Divisi'}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-primary-foreground/15 px-2.5 py-0.5">
                <Building2 className="size-3" aria-hidden />
                {orgName(user.orgId)}
              </span>
            </div>
          </div>
        </div>
        <div className="text-xs text-primary-foreground/80 md:text-right">
          <p>Login terakhir</p>
          <p className="font-medium text-primary-foreground">{user.lastLogin ? formatDateTime(user.lastLogin) : '-'}</p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Ubah Identitas Akun" description="Perbarui nama, NIK, nomor HP, dan jabatan Anda">
          <form onSubmit={handleProfileSubmit} className="flex flex-col gap-4">
            <Field label="Email (Login)" htmlFor="prof-email" hint="Hubungi Super Admin (Bagian Litbang) untuk mengubah email atau peran">
              <Input id="prof-email" value={user.email} disabled className="bg-muted" />
            </Field>
            <Field label="Nama lengkap" htmlFor="prof-name" required>
              <Input id="prof-name" value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="NIK" htmlFor="prof-nip">
                <Input id="prof-nip" value={nip} onChange={(e) => setNip(e.target.value)} />
              </Field>
              <Field label="No. HP" htmlFor="prof-phone">
                <Input id="prof-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </Field>
              <Field label="Jabatan" htmlFor="prof-pos" className="sm:col-span-2">
                <Input id="prof-pos" value={position} onChange={(e) => setPosition(e.target.value)} />
              </Field>
            </div>
            <div className="flex justify-end">
              <Button type="submit" disabled={savingProfile} className="bg-brand-gradient">
                {savingProfile ? <Loader2 className="animate-spin" /> : <Save />} Simpan profil
              </Button>
            </div>
          </form>
        </Panel>

        <Panel title="Ubah Kata Sandi" description="Gunakan minimal 6 karakter untuk keamanan akun">
          <form onSubmit={handlePasswordSubmit} className="flex flex-col gap-4">
            {pwError && (
              <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
                {pwError}
              </p>
            )}
            <Field label="Kata sandi saat ini" htmlFor="pw-cur" required>
              <Input
                id="pw-cur"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </Field>
            <Field label="Kata sandi baru" htmlFor="pw-new" required>
              <Input
                id="pw-new"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </Field>
            <Field label="Konfirmasi kata sandi baru" htmlFor="pw-conf" required>
              <Input
                id="pw-conf"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </Field>
            <div className="flex justify-end">
              <Button type="submit" variant="outline" disabled={savingPw}>
                {savingPw ? <Loader2 className="animate-spin" /> : <KeyRound />} Perbarui kata sandi
              </Button>
            </div>
          </form>
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Divisi & Cakupan Akses" description="Organisasi yang berada di bawah kewenangan akun Anda">
          <div className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <InfoRow label="Divisi Utama">{userOrg ? `${userOrg.name} (${userOrg.code})` : '-'}</InfoRow>
              <InfoRow label="Tingkat Organisasi">{userOrg?.type ? userOrg.type.toUpperCase() : '-'}</InfoRow>
              <InfoRow label="Status Akun">{user.active ? 'Aktif' : 'Nonaktif'}</InfoRow>
              <InfoRow label="Jumlah Divisi dalam Cakupan">{scopedOrgs.length} divisi</InfoRow>
            </div>
            <div className="flex flex-wrap gap-1.5 border-t pt-3">
              {scopedOrgs.map((o) => (
                <span key={o.id} className="inline-flex items-center gap-1 rounded-md border bg-muted/50 px-2 py-1 text-[11px] font-medium text-foreground">
                  <span className="tabular-nums text-brand">{o.code}</span> · {o.name}
                </span>
              ))}
            </div>
          </div>
        </Panel>

        <Panel title="Aktivitas Terakhir Saya" description="Perubahan data terakhir yang dilakukan akun ini" bodyClassName="p-0">
          <ul className="divide-y">
            {myLogs.length === 0 && (
              <li className="px-5 py-8 text-center text-xs text-muted-foreground">
                <UserCircle className="mx-auto mb-2 size-5 text-subtle" aria-hidden />
                Belum ada catatan aktivitas untuk akun ini.
              </li>
            )}
            {myLogs.map((log) => (
              <li key={log.id} className="flex flex-col gap-0.5 px-5 py-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-foreground">{log.action}</span>
                  <span className="text-[11px] text-muted-foreground">{formatDateTime(log.ts)}</span>
                </div>
                <span className="text-muted-foreground">{log.record !== '-' ? log.record : 'Akses akun'}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  )
}
