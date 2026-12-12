'use client'

import { useMemo, useState } from 'react'
import { CheckCircle2, Eye, EyeOff, Loader2, Pencil, Plus, Save, Search, ShieldCheck, Trash2, Users, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { DataTable, type Column } from '@/components/shared/data-table'
import { Field, PageHeader, Panel, StatCard } from '@/components/shared/page-header'
import { SimpleSelect } from '@/components/shared/simple-select'
import { formatDateTime } from '@/lib/format'
import { uid, useOrgName, useStore } from '@/lib/store'
import type { AppUser, Role } from '@/lib/types'
import { cn } from '@/lib/utils'

type UserFormState = AppUser & { password?: string; isNew?: boolean }

const emptyUser = (defaultOrgId: string): UserFormState => ({
  id: '',
  nip: '',
  phone: '',
  name: '',
  email: '',
  role: 'user',
  orgId: defaultOrgId,
  position: '',
  active: true,
  password: '',
  isNew: true,
})

export function UsersView() {
  const { ready, user: currentUser, users, orgs, saveUser, deleteUser } = useStore()
  const orgName = useOrgName()

  const [q, setQ] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [form, setForm] = useState<UserFormState | null>(null)
  const [showPassword, setShowPassword] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<AppUser | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const rows = useMemo(() => {
    const query = q.trim().toLowerCase()
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false
      if (statusFilter === 'active' && !u.active) return false
      if (statusFilter === 'inactive' && u.active) return false
      if (query && ![u.name, u.email, u.nip, u.phone, u.position, orgName(u.orgId)].some((v) => v.toLowerCase().includes(query))) {
        return false
      }
      return true
    })
  }, [users, roleFilter, statusFilter, q, orgName])

  if (!ready) return null

  const activeCount = users.filter((u) => u.active).length
  const adminCount = users.filter((u) => u.role === 'superadmin').length

  const submit = async () => {
    if (!form) return
    const isSuperAdmin = form.role === 'superadmin'
    if ((!isSuperAdmin && !form.name.trim()) || !/^\S+@\S+\.\S+$/.test(form.email.trim()) || !form.orgId) {
      setError(isSuperAdmin ? 'Email valid dan divisi wajib diisi.' : 'Nama, email valid, dan divisi wajib diisi.')
      return
    }
    if (isSuperAdmin && users.some((u) => u.role === 'superadmin' && u.id !== form.id)) {
      setError('Akun Super Admin hanya diperbolehkan satu akun.')
      return
    }
    if (form.password && form.password.length < 6) {
      setError('Kata sandi minimal 6 karakter.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await saveUser({
        id: form.id || uid('u'),
        nip: isSuperAdmin ? '' : form.nip.trim(),
        phone: isSuperAdmin ? '' : form.phone.trim(),
        name: isSuperAdmin ? 'Super Admin' : form.name.trim(),
        email: form.email.trim(),
        role: form.role,
        orgId: form.orgId,
        position: form.position.trim(),
        active: form.active,
        ...(form.password ? { password: form.password } : {}),
      })
      toast.success(form.isNew ? 'Pengguna baru ditambahkan' : 'Data pengguna diperbarui')
      setForm(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengguna')
    } finally {
      setSaving(false)
    }
  }

  const columns: Column<AppUser>[] = [
    {
      key: 'name',
      header: 'Pengguna',
      sortValue: (u) => (u.role === 'superadmin' ? 'Super Admin' : u.name),
      cell: (u) =>
        u.role === 'superadmin' ? (
          <div className="flex flex-col gap-0.5">
            <span className="font-medium text-foreground">Super Admin</span>
            <span className="text-[11px] text-muted-foreground">{u.email}</span>
          </div>
        ) : (
          <div className="flex flex-col gap-0.5">
            <span className="font-medium text-foreground">{u.name}</span>
            <span className="text-[11px] text-muted-foreground">{u.email}</span>
            <span className="text-[11px] text-muted-foreground">NIK {u.nip || '-'} · HP {u.phone || '-'}</span>
          </div>
        ),
    },
    {
      key: 'position',
      header: 'Jabatan & Divisi',
      sortValue: (u) => orgName(u.orgId),
      cell: (u) => (
        <div className="flex flex-col gap-0.5">
          <span className="text-xs font-medium text-foreground">{u.position || '-'}</span>
          <span className="text-[11px] text-muted-foreground">{orgName(u.orgId)}</span>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Peran',
      sortValue: (u) => u.role,
      cell: (u) => (
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold',
            u.role === 'superadmin' ? 'bg-navy text-primary-foreground' : 'bg-accent text-accent-foreground',
          )}
        >
          {u.role === 'superadmin' && <ShieldCheck className="size-3" />}
          {u.role === 'superadmin' ? 'Super Admin' : 'User Divisi'}
        </span>
      ),
    },
    {
      key: 'lastLogin',
      header: 'Login Terakhir',
      sortValue: (u) => u.lastLogin ?? '',
      className: 'text-xs text-muted-foreground whitespace-nowrap',
      cell: (u) => (u.lastLogin ? formatDateTime(u.lastLogin) : 'Belum pernah'),
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (u) => (u.active ? 1 : 0),
      cell: (u) => (
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium',
            u.active ? 'bg-risk-r/15 text-risk-r' : 'bg-muted text-muted-foreground',
          )}
        >
          {u.active ? <CheckCircle2 className="size-3" /> : <XCircle className="size-3" />}
          {u.active ? 'Aktif' : 'Nonaktif'}
        </span>
      ),
    },
    {
      key: 'act',
      header: '',
      headClassName: 'w-24 text-right',
      className: 'text-right whitespace-nowrap',
      cell: (u) => (
        <div className="inline-flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Ubah ${u.name}`}
            onClick={(e) => {
              e.stopPropagation()
              setError('')
              setShowPassword(false)
              setForm({ ...u, password: '', isNew: false })
            }}
          >
            <Pencil />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            disabled={u.id === currentUser?.id || u.role === 'superadmin'}
            className="text-destructive hover:text-destructive"
            aria-label={`Hapus ${u.role === 'superadmin' ? 'Super Admin' : u.name}`}
            onClick={(e) => {
              e.stopPropagation()
              setConfirmDelete(u)
            }}
          >
            <Trash2 />
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Manajemen Pengguna"
        description="Kelola akun pengguna divisi, super admin, divisi terkait, serta status aktif"
        actions={
          <Button
            className="bg-brand-gradient"
            onClick={() => {
              setError('')
              setShowPassword(false)
              setForm(emptyUser(orgs[0]?.id ?? 'org-root'))
            }}
          >
            <Plus /> Tambah Pengguna
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard tone="brand" label="Total Pengguna" value={users.length} icon={Users} />
        <StatCard label="Akun Aktif" value={activeCount} />
        <StatCard label="Akun Nonaktif" value={users.length - activeCount} />
        <StatCard label="Super Admin" value={adminCount} icon={ShieldCheck} />
      </div>

      <Panel bodyClassName="p-0">
        <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari nama, email, NIK, no. HP, jabatan, atau divisi..."
              className="pl-9"
              aria-label="Cari pengguna"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <SimpleSelect
              ariaLabel="Filter peran"
              className="w-40"
              value={roleFilter}
              onChange={setRoleFilter}
              options={[
                { value: 'all', label: 'Semua peran' },
                { value: 'user', label: 'User Divisi' },
                { value: 'superadmin', label: 'Super Admin' },
              ]}
            />
            <SimpleSelect
              ariaLabel="Filter status"
              className="w-40"
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: 'all', label: 'Semua status' },
                { value: 'active', label: 'Aktif' },
                { value: 'inactive', label: 'Nonaktif' },
              ]}
            />
          </div>
        </div>
        <DataTable columns={columns} rows={rows} emptyTitle="Tidak ada pengguna" emptyDescription="Ubah filter atau tambahkan pengguna baru." />
      </Panel>

      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{form?.isNew ? 'Tambah Pengguna Baru' : 'Ubah Data Pengguna'}</DialogTitle>
            <DialogDescription>
              {form?.isNew ? 'Jika kata sandi dikosongkan, sistem menetapkan sandi awal password123.' : 'Kosongkan kata sandi bila tidak ingin mengubahnya.'}
            </DialogDescription>
          </DialogHeader>
          {form && (
            <div className="grid gap-4 sm:grid-cols-2">
              {form.role !== 'superadmin' && (
                <Field label="Nama Lengkap" htmlFor="u-name" required className="sm:col-span-2">
                  <Input id="u-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </Field>
              )}
              <Field label="Email" htmlFor="u-email" required className={form.role === 'superadmin' ? 'sm:col-span-2' : undefined}>
                <Input id="u-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="divisi@thb.id" />
              </Field>
              {form.role !== 'superadmin' && (
                <>
                  <Field label="NIK" htmlFor="u-nip">
                    <Input id="u-nip" value={form.nip} onChange={(e) => setForm({ ...form, nip: e.target.value })} />
                  </Field>
                  <Field label="No. HP" htmlFor="u-phone">
                    <Input id="u-phone" type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                  </Field>
                </>
              )}
              <Field label="Peran" htmlFor="u-role" required>
                <SimpleSelect
                  id="u-role"
                  value={form.role}
                  onChange={(v) => setForm({ ...form, role: v as Role })}
                  options={[
                    { value: 'user', label: 'User Divisi' },
                    ...(form.role === 'superadmin' || adminCount === 0
                      ? [{ value: 'superadmin', label: 'Super Admin' }]
                      : []),
                  ]}
                />
              </Field>
              <Field label="Divisi" htmlFor="u-org" required>
                <SimpleSelect
                  id="u-org"
                  value={form.orgId}
                  onChange={(v) => setForm({ ...form, orgId: v })}
                  options={orgs
                    .filter((o) => o.active && o.isReportingUnit)
                    .map((o) => ({ value: o.id, label: `${o.code} – ${o.name}` }))}
                />
              </Field>
              <Field label="Jabatan" htmlFor="u-pos" className="sm:col-span-2">
                <Input id="u-pos" value={form.position} onChange={(e) => setForm({ ...form, position: e.target.value })} />
              </Field>
              <Field label="Kata Sandi" htmlFor="u-pw" hint="Minimal 6 karakter" className="sm:col-span-2">
                <div className="relative">
                  <Input
                    id="u-pw"
                    type={showPassword ? 'text' : 'password'}
                    value={form.password ?? ''}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder={form.isNew ? 'Opsional (default: password123)' : 'Biarkan kosong jika tidak diubah'}
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </Field>
              <div className="flex items-center justify-between rounded-lg border p-3 sm:col-span-2">
                <span className="text-xs font-medium">Status Akun Aktif</span>
                <Switch checked={form.active} onCheckedChange={(v) => setForm({ ...form, active: v })} />
              </div>
              {error && <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive sm:col-span-2">{error}</p>}
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setForm(null)}>Batal</Button>
            <Button disabled={saving} onClick={submit}>
              {saving ? <Loader2 className="animate-spin" /> : <Save />} Simpan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!confirmDelete}
        onOpenChange={(o) => !o && setConfirmDelete(null)}
        title="Hapus akun pengguna?"
        description={`Akun "${confirmDelete?.name}" (${confirmDelete?.email}) akan dihapus permanen dan tidak lagi dapat digunakan untuk masuk ke sistem.`}
        confirmLabel="Ya, Hapus"
        destructive
        onConfirm={async () => {
          if (!confirmDelete) return
          try {
            await deleteUser(confirmDelete.id)
            toast.success(`Pengguna "${confirmDelete.name}" berhasil dihapus`)
            setConfirmDelete(null)
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Gagal menghapus pengguna')
            setConfirmDelete(null)
          }
        }}
      />
    </div>
  )
}
