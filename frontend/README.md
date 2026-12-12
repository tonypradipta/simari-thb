# Frontend SIMARI THB

Next.js 16. Cara instalasi ada di [README utama](../README.md).

## Struktur

```text
app/          # Alamat halaman (route); isinya hanya memanggil komponen
components/   # Tampilan, satu folder per fitur (lihat tabel)
├── shared/   # Komponen bersama: tabel, badge, dialog konfirmasi, pemilih risiko
├── shell/    # Kerangka aplikasi: sidebar, header, pilihan periode
└── ui/       # Komponen dasar: tombol, input, dialog
hooks/        # Hook bersama, termasuk kriteria dari Master Data
lib/          # Data dan logika
├── api.ts          # Semua pemanggilan ke backend
├── store.tsx       # Data aplikasi dan aksi simpan/hapus
├── recap.ts        # Rumus rekapitulasi, status RTP, triwulan, dan tahun periode
├── risk-engine.ts  # Matriks, skor, dan tingkat risiko
├── fgd-import.ts   # Impor kuesioner FGD
├── export/         # Unduhan CSV, Word, Excel, dan foto dokumentasi
├── format.ts       # Format tanggal dan ukuran file
├── navigation.ts   # Isi menu
└── types.ts        # Tipe data
```

## Mencari sumber error

| Halaman | Folder komponen |
|---|---|
| `/unit/dashboard`, `/admin/dashboard` | `components/dashboard` |
| `/unit/konteks` | `components/context` |
| `/unit/risk-register`, `/admin/risk-register` | `components/register` |
| `/unit/analisis` | `components/analysis` |
| `/unit/evaluasi` | `components/evaluation` |
| `/unit/rca` | `components/rca` |
| `/unit/monitoring`, `/admin/monitoring` | `components/monitoring` |
| `/unit/peta-risiko`, `/admin/peta-risiko` | `components/risk-map` |
| `/unit/laporan` | `components/report` |
| `/admin/pemeriksaan`, `/admin/konsolidasi`, dan menu admin lain | `components/admin` |
| `/login`, `/lupa-password`, `/profil` | `components/auth` |
| `/notifikasi` | `components/notifications` |

Data gagal disimpan: periksa `lib/api.ts`, lalu controller terkait di [backend](../backend/README.md).
