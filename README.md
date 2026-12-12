# SIMARI THB

**Sistem Informasi Manajemen Risiko Perumda Air Minum Tirta Hita Buleleng**

SIMARI THB merupakan aplikasi manajemen risiko dengan arsitektur terpisah antara backend REST API dan frontend web.

## Teknologi

| Bagian | Teknologi |
|---|---|
| Backend | Laravel 10, PHP 8.1+, Laravel Sanctum |
| Database | MySQL |
| Frontend | Next.js 16, React 19, TypeScript |
| Styling | Tailwind CSS |
| Package manager frontend | npm (menggunakan `package-lock.json`) |

## Struktur Proyek

```text
simari-thb/
├── backend/       # Laravel REST API
├── frontend/      # Next.js web application
└── README.md
```

Rincian folder dan panduan mencari sumber error ada di [backend/README.md](backend/README.md) dan [frontend/README.md](frontend/README.md).

## Prasyarat

Pastikan perangkat sudah memiliki:

- Git
- PHP **8.1 atau lebih baru** beserta ekstensi PHP yang dibutuhkan Laravel (termasuk `pdo_mysql`, `mbstring`, `openssl`, `fileinfo`, `curl`, dan `xml`)
- Composer
- MySQL 8 atau kompatibel
- Node.js **20.9 atau lebih baru** dan npm

Di Windows, Laragon dapat digunakan untuk menyediakan PHP, MySQL, dan lingkungan pengembangan lokal. Pastikan PHP, Composer, Node.js, npm, dan MySQL dapat dijalankan dari terminal.

---

## Instalasi dari Awal

Langkah berikut menggunakan **Windows PowerShell**. Jika menggunakan macOS/Linux, sesuaikan perintah penyalinan file environment dengan sistem operasi.

### 1. Clone repository

Buka terminal pada direktori tempat proyek akan disimpan, kemudian jalankan:

```bash
git clone https://github.com/tonypradipta/simari-thb.git
cd simari-thb
```

### 2. Siapkan database MySQL

Jalankan MySQL melalui Laragon atau layanan MySQL yang digunakan.

Buat database bernama `simari_thb`. Bisa melalui phpMyAdmin dengan menjalankan SQL berikut:

```sql
CREATE DATABASE simari_thb
CHARACTER SET utf8mb4
COLLATE utf8mb4_unicode_ci;
```

### 3. Instalasi dan konfigurasi backend

Buka terminal, lalu masuk ke direktori backend:

```powershell
cd backend
composer install
Copy-Item .env.example .env
```

Buka file `backend/.env`, lalu sesuaikan konfigurasi aplikasi dan database. Contoh konfigurasi lokal:

```env
APP_NAME="SIMARI THB"
APP_ENV=local
APP_DEBUG=true
APP_URL=http://localhost:8000
FRONTEND_URL=http://localhost:3000

DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=simari_thb
DB_USERNAME=root
DB_PASSWORD=
```

Sesuaikan `DB_USERNAME` dan `DB_PASSWORD` dengan konfigurasi MySQL di komputer masing-masing. Jangan mengganti atau membagikan kredensial database pribadi.

Setelah konfigurasi selesai, jalankan perintah berikut dari folder `backend`:

```bash
php artisan key:generate
php artisan migrate --seed
php artisan storage:link
```

Perintah `migrate --seed` akan membuat tabel database sekaligus mengisi data awal/demo yang disediakan oleh aplikasi.

Jalankan backend:

```bash
php artisan serve --host=127.0.0.1 --port=8000
```

Backend berjalan di:

- API: http://localhost:8000/api
- Pemeriksaan API: http://localhost:8000/api/health

Biarkan terminal backend tetap berjalan.

### 4. Instalasi dan konfigurasi frontend

Buka **terminal baru** dari direktori utama proyek, lalu masuk ke folder frontend:

```powershell
cd frontend
Copy-Item .env.example .env.local
npm ci
```

Pastikan file `frontend/.env.local` berisi alamat backend berikut:

```env
NEXT_PUBLIC_API_URL=http://localhost:8000/api
```

Jika alamat atau port backend diubah, sesuaikan nilai tersebut.

Jalankan frontend:

```bash
npm run dev
```

Frontend dapat diakses melalui:

**http://localhost:3000**

Pastikan terminal backend dan frontend tetap berjalan selama aplikasi digunakan.

---

## Akun Demo

Setelah proses seeding berhasil, aplikasi menyediakan akun demo berikut. Seluruh akun menggunakan kata sandi awal:

```text
password123
```

| Peran/Unit | Email |
|---|---|
| Super Admin / Litbang | `litbang@thb.id` |
| Distribusi | `distribusi@thb.id` |
| Keuangan | `keuangan@thb.id` |
| Produksi | `produksi@thb.id` |
| Hubungan Langganan | `hublang@thb.id` |
| Umum | `umum@thb.id` |
| Sekretariat Perusahaan | `sekper@thb.id` |
| Perencana Teknik | `perencana@thb.id` |
| Cabang Seririt | `seririt@thb.id` |
| Cabang Kubutambahan | `kubutambahan@thb.id` |
| Cabang Lovina | `lovina@thb.id` |
| Cabang Busungbiu | `busungbiu@thb.id` |
| SPI | `spi@thb.id` |
| Kepala Litbang | `divisi.litbang@thb.id` |

> **Catatan keamanan:** akun dan kata sandi di atas ditujukan untuk kebutuhan demonstrasi/pengembangan lokal. Ganti kata sandi sebelum aplikasi digunakan di lingkungan produksi. Jangan gunakan akun demo untuk data atau layanan operasional.

---

## Verifikasi Instalasi

Sebelum menggunakan aplikasi, pastikan:

1. MySQL sudah aktif dan database `simari_thb` berhasil dibuat.
2. Backend dapat diakses melalui http://localhost:8000/api/health dan mengembalikan status `ok`.
3. Frontend dapat dibuka melalui http://localhost:3000.
4. Login dapat dilakukan menggunakan salah satu akun demo di atas.

## Troubleshooting

**1. Perintah `composer`, `php`, atau `npm` tidak dikenali**

Pastikan PHP, Composer, dan Node.js sudah terinstal serta direktori executable-nya sudah ditambahkan ke PATH. Tutup dan buka kembali terminal setelah mengubah PATH.

**2. Koneksi database gagal**

Pastikan MySQL aktif, database `simari_thb` sudah dibuat, dan konfigurasi `DB_HOST`, `DB_PORT`, `DB_USERNAME`, serta `DB_PASSWORD` pada `backend/.env` sudah benar. Pastikan ekstensi PHP `pdo_mysql` aktif.

**3. Frontend tidak dapat terhubung ke backend**

Pastikan backend sedang berjalan dan nilai `NEXT_PUBLIC_API_URL` pada `frontend/.env.local` mengarah ke alamat API yang benar. Setelah mengubah file environment, jalankan ulang server frontend.

**4. Perintah `php artisan storage:link` gagal**

Pastikan perintah dijalankan dari folder `backend` dan PHP memiliki izin untuk membuat symbolic link. Pada Windows, periksa izin pengguna atau jalankan terminal dengan hak akses yang sesuai.

**5. Ingin mengulang pengisian data demo**

Perintah `php artisan migrate:fresh --seed` akan menghapus seluruh tabel beserta data yang ada, kemudian membuat ulang database dan data demo. Gunakan hanya pada database lokal yang boleh dihapus, bukan database yang berisi data penting.

## Catatan Pengembangan

- File environment lokal (`backend/.env` dan `frontend/.env.local`) tidak boleh diunggah ke repository.
- Jalankan backend sebelum frontend agar permintaan API dapat diproses.
- Untuk memasang ulang dependensi frontend berdasarkan lockfile, gunakan `npm ci`.
- Untuk memasang ulang dependensi backend, gunakan `composer install`.
