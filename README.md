# SIMARI THB

Sistem Informasi Manajemen Risiko Perumda Air Minum Tirta Hita Buleleng.

Project ini dipisahkan menjadi dua folder mandiri:
- `backend/` — Laravel 10 (PHP 8.1+, Sanctum REST API, MySQL)
- `frontend/` — Next.js 16 (App Router, TypeScript, Tailwind CSS)

## Prasyarat
- **Laragon** (PHP >= 8.1, MySQL >= 8.0, Composer)
- **Node.js** >= 20 dan **pnpm** (atau `npm`)

---

## Urutan Menjalankan Aplikasi

> Jalankan **Backend** terlebih dahulu hingga server API aktif, baru jalankan **Frontend**.

### 1. Menjalankan Backend (`backend/`)

1. Buka terminal dan masuk ke folder `backend`:
   ```powershell
   cd backend
   ```
2. Pasang dependensi PHP:
   ```powershell
   composer install
   ```
3. Salin file konfigurasi `.env.example` menjadi `.env`:
   ```powershell
   Copy-Item .env.example .env
   ```
   Pastikan konfigurasi database di `backend/.env` sesuai dengan MySQL Laragon Anda:
   ```env
   APP_URL=http://localhost:8000
   FRONTEND_URL=http://localhost:3000

   DB_CONNECTION=mysql
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_DATABASE=simari_thb
   DB_USERNAME=root
   DB_PASSWORD=
   ```
4. Pastikan layanan MySQL di Laragon aktif, lalu buat database `simari_thb`:
   ```powershell
   mysql -h 127.0.0.1 -u root -e "CREATE DATABASE IF NOT EXISTS simari_thb CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
   ```
5. Generate application key, jalankan migrasi + seeder, dan buat symlink storage:
   ```powershell
   php artisan key:generate
   php artisan migrate --seed
   php artisan storage:link
   ```
6. Jalankan server API Laravel:
   ```powershell
   php artisan serve --port=8000
   ```
   Backend API akan berjalan di `http://localhost:8000/api` (cek kesehatan di `http://localhost:8000/api/health`).

---

### 2. Menjalankan Frontend (`frontend/`)

1. Buka **terminal baru** (biarkan terminal backend tetap berjalan) dan masuk ke folder `frontend`:
   ```powershell
   cd frontend
   ```
2. Pasang dependensi Node.js:
   ```powershell
   pnpm install
   ```
   *(atau `npm install` jika menggunakan npm)*
3. Salin file `.env.example` menjadi `.env.local`:
   ```powershell
   Copy-Item .env.example .env.local
   ```
   Pastikan isi `frontend/.env.local` mengarah ke server backend:
   ```env
   NEXT_PUBLIC_API_URL=http://localhost:8000/api
   ```
4. Jalankan server development Next.js:
   ```powershell
   pnpm dev
   ```
   *(atau `npm run dev`)*
5. Buka browser dan akses `http://localhost:3000`.

---

## Akun Login Default (Seed)

Seluruh akun hasil seeder menggunakan kata sandi default: `password123`

- **Super Admin (Litbang)**:
  - `litbang@thb.id` (Kepala Bagian Litbang)
  - `staf.litbang@thb.id` (Staf Litbang / Koordinator MR)
- **User Divisi**:
  - `distribusi@thb.id` (Bagian Distribusi)
  - `keuangan@thb.id` (Bagian Keuangan)
  - `produksi@thb.id` (Bagian Produksi)
  - `hublang@thb.id` (Bagian Hubungan Langganan)
  - `umum@thb.id` (Bagian Umum)
  - `sekper@thb.id` (Bagian Sekretariat Perusahaan)
  - `perencana@thb.id` (Bagian Perencana Teknik)
  - `seririt@thb.id` (Cabang Seririt)
  - `kubutambahan@thb.id` (Cabang Kubutambahan)
