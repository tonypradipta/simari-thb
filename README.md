# SIMARI THB

**Sistem Informasi Manajemen Risiko — Perumda Air Minum Tirta Hita Buleleng**

Aplikasi web untuk mencatat, menilai, menangani, dan memantau risiko di setiap divisi, sampai laporannya diperiksa dan digabungkan di tingkat perusahaan.

[Alur kerja](#alur-kerja) · [Fitur](#fitur) · [Instalasi](#instalasi) · [Akun demo](#akun-demo) · [Memperbarui](#memperbarui-dari-github) · [Kendala umum](#kendala-umum)

## Alur Kerja

```mermaid
flowchart LR
  A[Konteks] --> B[Risk Register] --> C[RCA] --> D[Analisis Risiko] --> E[Evaluasi dan RTP] --> F[Monitoring] --> G[Laporan Divisi]
  G --> H{Pemeriksaan Super Admin}
  H -- Perlu revisi --> G
  H -- Disetujui --> I[Konsolidasi]
```

| Peran | Yang dapat dilakukan |
|---|---|
| **User divisi** | Mengisi dan mengubah data risiko divisinya, lalu mengajukan laporan |
| **Super Admin** | Memantau data risiko semua divisi (tanpa mengubahnya), memeriksa laporan, membuat konsolidasi, serta mengelola pengguna, organisasi, periode, dan master data |

## Fitur

**User divisi**

- **Konteks Manajemen Risiko**: sasaran, proses bisnis, pemangku kepentingan, dan selera risiko.
- **Risk Register**: daftar risiko dengan tahap kemajuan dan tombol menuju langkah berikutnya.
- **Root Cause Analysis** dan **Analisis Risiko**: penilaian inheren dan residual pada matriks 5×5, langsung atau melalui FGD.
- **Evaluasi Risiko**: keputusan, rencana pengendalian (RTP), dan perkiraan skor setelah pengendalian.
- **Monitoring Pengendalian**: progres RTP dengan foto bukti, serta keterjadian risiko per Triwulan I–IV. Triwulan yang terkunci dapat diajukan untuk dibuka kembali.
- **Laporan Divisi**: checklist kelengkapan, pengajuan, dan unduhan Excel/PDF.

**Super Admin**

- **Dashboard, Peta Risiko, Seluruh Risk Register, dan Monitoring** untuk memantau semua divisi.
- **Pemeriksaan Laporan**: setujui, minta revisi, kunci, atau buka kembali.
- **Periode Manajemen Risiko**: buka periode tahunan sebelum divisi dapat mengisi data, tutup di akhir tahun, tutup atau buka triwulan, serta verifikasi pengajuan buka kunci per divisi.
- **Konsolidasi Laporan**: gabungan laporan divisi per triwulan ke Word/PDF lengkap dengan foto. Isi setiap batch diarsipkan saat dibuat.
- **Master Data**: kriteria kemungkinan dan dampak; setiap perubahan tercatat di Audit Trail.
- **Organisasi, Pengguna, Periode, Pengaturan, dan Audit Trail**.

## Teknologi

| Bagian | Teknologi |
|---|---|
| Backend | Laravel 10, PHP 8.1+, Laravel Sanctum |
| Database | MySQL 8 |
| Frontend | Next.js 16, React 19, TypeScript, Tailwind CSS 4, Three.js |

```text
simari-thb/
├── backend/    # REST API Laravel
└── frontend/   # Aplikasi web Next.js
```

Susunan folder dan panduan mencari sumber error: [backend/README.md](backend/README.md) dan [frontend/README.md](frontend/README.md).

## Instalasi

**Yang dibutuhkan:** Git, PHP 8.1+ (ekstensi `pdo_mysql`, `mbstring`, `openssl`, `fileinfo`, `curl`, `xml`), Composer, MySQL 8, dan Node.js 20.9+. Di Windows, PHP dan MySQL bisa disediakan oleh Laragon.

Perintah di bawah memakai Windows PowerShell. Di macOS/Linux, ganti `Copy-Item` dengan `cp`.

### 1. Ambil kode

Repositori ini private, jadi Anda perlu diundang sebagai kolaborator dan login ke GitHub.

```powershell
git clone https://github.com/tonypradipta/simari-thb.git
cd simari-thb
```

### 2. Buat database

```sql
CREATE DATABASE simari_thb CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

### 3. Siapkan backend

```powershell
cd backend
composer install
Copy-Item .env.example .env
php artisan key:generate
```

Sesuaikan `DB_USERNAME` dan `DB_PASSWORD` di `backend/.env` dengan MySQL Anda, lalu:

```powershell
php artisan migrate --seed
php artisan serve
```

Backend siap bila http://localhost:8000/api/health menampilkan status `ok`. Biarkan terminal ini tetap berjalan.

### 4. Siapkan frontend

Buka terminal baru dari folder utama proyek:

```powershell
cd frontend
Copy-Item .env.example .env.local
npm ci
npm run dev
```

Buka **http://localhost:3000**.

## Akun Demo

Semua akun memakai kata sandi awal `password123`.

| Peran | Divisi | Email |
|---|---|---|
| **Super Admin** | Litbang | `superadmin@thb.id` |
| User | Bidang Transmisi & Distribusi | `distribusi@thb.id` |
| User | Bidang Keuangan | `keuangan@thb.id` |
| User | Bidang Produksi | `produksi@thb.id` |
| User | Bidang Hubungan Pelanggan | `hublang@thb.id` |
| User | Bidang Umum | `umum@thb.id` |
| User | Bidang Perencana Teknik | `perencana@thb.id` |
| User | Sekretaris Perusahaan | `sekper@thb.id` |
| User | SPI | `spi@thb.id` |
| User | Penelitian & Pengembangan | `litbang@thb.id` |
| User | Cabang Seririt | `seririt@thb.id` |
| User | Cabang Kubutambahan | `kubutambahan@thb.id` |
| User | Cabang Lovina | `lovina@thb.id` |
| User | Cabang Busungbiu | `busungbiu@thb.id` |

> Akun ini hanya untuk pengembangan. Ganti semua kata sandi sebelum aplikasi dipakai dengan data sungguhan.

## Memperbarui dari GitHub

```powershell
git pull
cd backend
composer install
php artisan migrate
cd ../frontend
npm ci
```

Setelah itu jalankan ulang backend dan frontend. Perintah `migrate` hanya menambah perubahan tabel, data yang ada tidak dihapus.

Foto bukti disimpan di folder privat. Jika masih ada foto lama di folder publik, ikuti [docs/audit-final/MIGRASI.md](docs/audit-final/MIGRASI.md).

## Menjalankan Tes Backend

Tes memakai database terpisah bernama `simari_thb_test` (lihat `backend/.env.testing`). Buat database itu sekali, lalu dari folder `backend`:

```powershell
php artisan migrate:fresh --seed --env=testing
php artisan test
```

## Kendala Umum

| Masalah | Yang perlu diperiksa |
|---|---|
| `php`, `composer`, atau `npm` tidak dikenali | Pastikan sudah terpasang dan ada di PATH, lalu buka ulang terminal |
| Koneksi database gagal | MySQL menyala, database `simari_thb` sudah dibuat, dan isian `DB_*` di `backend/.env` benar |
| Frontend tidak terhubung ke backend | Backend berjalan dan `NEXT_PUBLIC_API_URL` di `frontend/.env.local` benar; jalankan ulang frontend setelah mengubahnya |
| Error tabel atau kolom tidak ditemukan | Jalankan `php artisan migrate` setelah mengambil pembaruan |
| Foto bukti ditolak | Hanya JPG dan PNG yang diterima, dengan batas ukuran di menu Pengaturan |
| Ingin mengulang data demo | `php artisan migrate:fresh --seed` **menghapus semua data**; gunakan hanya di database lokal |

## Catatan Keamanan

- Jangan mengunggah `backend/.env` dan `frontend/.env.local`. Keduanya sudah diabaikan Git.
- **Repositori ini harus tetap private.** `backend/database/seeders/data/kontak-pimpinan.json` berisi NIK dan nomor HP pimpinan. Sebelum repositori dibuka untuk umum, hapus berkas itu dari seluruh riwayat Git, bukan hanya dari versi terakhir.
