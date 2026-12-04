'use client'

import { useEffect, useState } from 'react'
import { Loader2, Save, Settings } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Field, PageHeader, Panel } from '@/components/shared/page-header'
import { useStore } from '@/lib/store'
import type { SystemSettings } from '@/lib/types'

export function SettingsView() {
  const { ready, settings, updateSettings } = useStore()
  const [form, setForm] = useState<SystemSettings>(settings)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setForm(settings)
  }, [settings])

  if (!ready) return null

  const save = async () => {
    if (form.fgdRespondents < 1 || form.fgdRespondents > 50) {
      toast.error('Jumlah responden FGD harus antara 1 dan 50')
      return
    }
    if (form.maxUploadMb < 1 || form.maxUploadMb > 100) {
      toast.error('Batas ukuran unggah harus antara 1 dan 100 MB')
      return
    }
    setSaving(true)
    try {
      await updateSettings(form)
      toast.success('Pengaturan sistem berhasil disimpan')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Pengaturan Sistem"
        description="Konfigurasi parameter penilaian risiko, batasan unggah dokumen, dan alur persetujuan"
        actions={
          <Button className="bg-brand-gradient" disabled={saving} onClick={save}>
            {saving ? <Loader2 className="animate-spin" /> : <Save />} Simpan Pengaturan
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Parameter Penilaian & Berkas" description="Pengaturan teknis untuk FGD, draft, dan lampiran bukti">
          <div className="flex flex-col gap-4">
            <Field label="Jumlah Responden FGD Default" htmlFor="set-fgd" hint="Jumlah responden standar pada sesi FGD penilaian risiko (1–50)">
              <Input
                id="set-fgd"
                type="number"
                min={1}
                max={50}
                value={form.fgdRespondents}
                onChange={(e) => setForm({ ...form, fgdRespondents: Number(e.target.value) })}
              />
            </Field>
            <Field label="Batas Maksimum Ukuran Lampiran (MB)" htmlFor="set-upload" hint="Batas ukuran per berkas PDF/PNG/JPG/XLSX/DOCX (1–100 MB)">
              <Input
                id="set-upload"
                type="number"
                min={1}
                max={100}
                value={form.maxUploadMb}
                onChange={(e) => setForm({ ...form, maxUploadMb: Number(e.target.value) })}
              />
            </Field>
          </div>
        </Panel>

        <Panel title="Alur Kerja & Fitur Aktif" description="Pengaturan modul tambahan dan persetujuan berjenjang">
          <div className="flex flex-col gap-3">
            <div className="flex items-start justify-between gap-4 rounded-lg border p-3.5">
              <div className="flex flex-col gap-0.5">
                <span className="text-xs font-semibold text-foreground">Penilaian Setelah Perlakuan (Treated Risk)</span>
                <span className="text-[11px] text-muted-foreground">Aktifkan tahap penilaian proyeksi risiko setelah RTP selesai dilaksanakan.</span>
              </div>
              <Switch
                checked={form.treatedAssessmentEnabled}
                onCheckedChange={(v) => setForm({ ...form, treatedAssessmentEnabled: v })}
              />
            </div>

            <div className="flex items-start justify-between gap-4 rounded-lg border p-3.5">
              <div className="flex flex-col gap-0.5">
                <span className="text-xs font-semibold text-foreground">Simpan Otomatis Draft</span>
                <span className="text-[11px] text-muted-foreground">Izinkan penyimpanan bertahap sebagai draft sebelum validasi final.</span>
              </div>
              <Switch
                checked={form.autosaveDraft}
                onCheckedChange={(v) => setForm({ ...form, autosaveDraft: v })}
              />
            </div>

            <div className="flex items-start justify-between gap-4 rounded-lg border p-3.5">
              <div className="flex flex-col gap-0.5">
                <span className="text-xs font-semibold text-foreground">Wajib Reviu SPI</span>
                <span className="text-[11px] text-muted-foreground">Menandai perlunya pemeriksaan Satuan Pengawasan Intern sebelum persetujuan akhir.</span>
              </div>
              <Switch
                checked={form.spiApprovalRequired}
                onCheckedChange={(v) => setForm({ ...form, spiApprovalRequired: v })}
              />
            </div>

            <div className="flex items-start justify-between gap-4 rounded-lg border p-3.5">
              <div className="flex flex-col gap-0.5">
                <span className="text-xs font-semibold text-foreground">Wajib Persetujuan Direksi</span>
                <span className="text-[11px] text-muted-foreground">Menandai perlunya eskalasi keputusan tingkat Direksi untuk pengesahan laporan.</span>
              </div>
              <Switch
                checked={form.directorApprovalRequired}
                onCheckedChange={(v) => setForm({ ...form, directorApprovalRequired: v })}
              />
            </div>
          </div>
        </Panel>
      </div>

      <div className="flex items-center justify-between rounded-xl border bg-card px-5 py-3 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-2">
          <Settings className="size-4 text-brand" /> Perubahan pengaturan langsung tersimpan ke database dan tercatat di Audit Trail.
        </span>
      </div>
    </div>
  )
}
