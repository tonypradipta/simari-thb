'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { FileUp, FolderOpen, Loader2, Paperclip, Search, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { DataTable, type Column } from '@/components/shared/data-table'
import { Field, PageHeader, Panel, StatCard } from '@/components/shared/page-header'
import { SimpleSelect } from '@/components/shared/simple-select'
import { formatDateTime, formatSize } from '@/lib/format'
import { useOrgName, useStore } from '@/lib/store'
import type { Attachment } from '@/lib/types'

const ALLOWED = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]

export function DocumentsView() {
  const { ready, attachments, risks, rtps, orgs, settings, uploadAttachment, deleteAttachment } = useStore()
  const orgName = useOrgName()

  const [q, setQ] = useState('')
  const [unitFilter, setUnitFilter] = useState('all')
  const [uploadOpen, setUploadOpen] = useState(false)
  const [riskId, setRiskId] = useState('')
  const [rtpId, setRtpId] = useState('')
  const [desc, setDesc] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<Attachment | null>(null)

  const reportingUnits = useMemo(
    () => orgs.filter((o) => o.isReportingUnit).map((o) => ({ value: o.id, label: o.name })),
    [orgs],
  )
  const riskById = useMemo(() => new Map(risks.map((r) => [r.id, r])), [risks])

  const rows = useMemo(() => {
    const query = q.trim().toLowerCase()
    return attachments.filter((a) => {
      if (unitFilter !== 'all' && a.orgId !== unitFilter) return false
      if (query) {
        const risk = riskById.get(a.riskId)
        const hay = [a.name, a.description, a.uploadedBy, risk?.number ?? '', orgName(a.orgId)]
        if (!hay.some((v) => v.toLowerCase().includes(query))) return false
      }
      return true
    })
  }, [attachments, unitFilter, q, riskById, orgName])

  if (!ready) return null

  const totalSize = attachments.reduce((sum, a) => sum + a.size, 0)
  const selectedRiskRtps = rtps.filter((t) => t.riskId === riskId)

  const handleUpload = async () => {
    if (!riskId || !file) {
      toast.error('Pilih risiko terkait dan berkas yang akan diunggah.')
      return
    }
    if (!ALLOWED.includes(file.type)) {
      toast.error('Format tidak didukung. Gunakan PDF, PNG, JPG, XLSX, atau DOCX.')
      return
    }
    if (file.size > settings.maxUploadMb * 1024 * 1024) {
      toast.error(`Ukuran maksimum ${settings.maxUploadMb} MB`)
      return
    }
    setUploading(true)
    try {
      await uploadAttachment(file, riskId, rtpId, desc.trim() || 'Dokumen pendukung')
      toast.success(`${file.name} berhasil diunggah`)
      setUploadOpen(false)
      setFile(null)
      setDesc('')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengunggah dokumen')
    } finally {
      setUploading(false)
    }
  }

  const columns: Column<Attachment>[] = [
    {
      key: 'name',
      header: 'Dokumen',
      sortValue: (a) => a.name,
      cell: (a) => (
        <div className="flex items-start gap-2.5">
          <Paperclip className="mt-0.5 size-4 shrink-0 text-brand" />
          <div className="flex flex-col gap-0.5">
            {a.url ? (
              <a href={a.url} target="_blank" rel="noreferrer" className="font-medium text-brand hover:underline">
                {a.name}
              </a>
            ) : (
              <span className="font-medium text-foreground">{a.name}</span>
            )}
            <span className="text-[11px] text-muted-foreground">{a.description || '-'} · {formatSize(a.size)}</span>
          </div>
        </div>
      ),
    },
    {
      key: 'risk',
      header: 'Risiko & Divisi',
      sortValue: (a) => riskById.get(a.riskId)?.number ?? '',
      cell: (a) => {
        const r = riskById.get(a.riskId)
        return (
          <div className="flex flex-col gap-0.5 text-xs">
            {r ? (
              <Link href={`/admin/risk-register/${r.id}`} className="font-mono font-semibold text-brand hover:underline">
                {r.number}
              </Link>
            ) : (
              <span>-</span>
            )}
            <span className="text-[11px] text-muted-foreground">{orgName(a.orgId)}</span>
          </div>
        )
      },
    },
    {
      key: 'uploader',
      header: 'Diunggah Oleh',
      sortValue: (a) => a.uploadedAt,
      cell: (a) => (
        <div className="flex flex-col gap-0.5 text-xs">
          <span>{a.uploadedBy}</span>
          <span className="text-[11px] text-muted-foreground">{formatDateTime(a.uploadedAt)}</span>
        </div>
      ),
    },
    {
      key: 'act',
      header: '',
      headClassName: 'w-16 text-right',
      className: 'text-right',
      cell: (a) => (
        <Button variant="ghost" size="icon-sm" aria-label={`Hapus ${a.name}`} onClick={() => setConfirmDelete(a)}>
          <Trash2 />
        </Button>
      ),
    },
  ]

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Manajemen Dokumen"
        description={`Repositori bukti dukung pengendalian & monitoring (maks ${settings.maxUploadMb} MB per berkas)`}
        actions={
          <Button
            className="bg-brand-gradient"
            disabled={risks.length === 0}
            onClick={() => {
              setRiskId(risks[0]?.id ?? '')
              setRtpId('')
              setDesc('')
              setFile(null)
              setUploadOpen(true)
            }}
          >
            <FileUp /> Unggah Dokumen
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <StatCard tone="brand" label="Total Dokumen" value={attachments.length} icon={FolderOpen} />
        <StatCard label="Total Ukuran" value={formatSize(totalSize)} />
        <StatCard label="Batas Unggah" value={`${settings.maxUploadMb} MB`} hint="PDF, PNG, JPG, XLSX, DOCX" />
      </div>

      <Panel bodyClassName="p-0">
        <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari nama berkas, keterangan, nomor risiko, atau pengunggah..."
              className="pl-9"
              aria-label="Cari dokumen"
            />
          </div>
          <SimpleSelect
            ariaLabel="Filter divisi"
            className="w-52"
            value={unitFilter}
            onChange={setUnitFilter}
            options={[{ value: 'all', label: 'Semua divisi' }, ...reportingUnits]}
          />
        </div>
        <DataTable
          columns={columns}
          rows={rows}
          emptyTitle="Belum ada dokumen tersimpan"
          emptyDescription="Dokumen bukti yang diunggah dari divisi atau halaman ini akan tampil di sini."
        />
      </Panel>

      <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Unggah Dokumen Pendukung</DialogTitle>
            <DialogDescription>Tautkan dokumen bukti ke risiko dan RTP terkait.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <Field label="Risiko Terkait" htmlFor="doc-risk" required>
              <SimpleSelect
                id="doc-risk"
                value={riskId}
                onChange={(v) => {
                  setRiskId(v)
                  setRtpId('')
                }}
                options={risks.map((r) => ({ value: r.id, label: `${r.number} – ${r.event.slice(0, 50)}` }))}
              />
            </Field>
            <Field label="RTP Terkait (Opsional)" htmlFor="doc-rtp">
              <SimpleSelect
                id="doc-rtp"
                value={rtpId}
                onChange={setRtpId}
                options={[{ value: '', label: 'Tidak terkait RTP tertentu' }, ...selectedRiskRtps.map((t) => ({ value: t.id, label: t.description.slice(0, 50) }))]}
              />
            </Field>
            <Field label="Keterangan" htmlFor="doc-desc">
              <Input id="doc-desc" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="mis. Berita acara pelaksanaan" />
            </Field>
            <Field label="Berkas" htmlFor="doc-file" required hint={`PDF, PNG, JPG, XLSX, DOCX · maks ${settings.maxUploadMb} MB`}>
              <Input id="doc-file" type="file" accept=".pdf,.png,.jpg,.jpeg,.xlsx,.docx" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setUploadOpen(false)}>Batal</Button>
            <Button disabled={uploading || !file || !riskId} onClick={handleUpload}>
              {uploading ? <Loader2 className="animate-spin" /> : <FileUp />} Unggah
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!confirmDelete}
        onOpenChange={(o) => !o && setConfirmDelete(null)}
        title="Hapus dokumen?"
        description={`Berkas "${confirmDelete?.name}" akan dihapus permanen dari penyimpanan server.`}
        confirmLabel="Hapus"
        destructive
        onConfirm={async () => {
          if (!confirmDelete) return
          try {
            await deleteAttachment(confirmDelete.id)
            toast.success('Dokumen dihapus')
            setConfirmDelete(null)
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Gagal menghapus dokumen')
          }
        }}
      />
    </div>
  )
}
