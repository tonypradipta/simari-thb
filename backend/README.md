# Backend SIMARI THB

REST API Laravel 10. Cara instalasi ada di [README utama](../README.md).

## Struktur

```text
app/
├── Http/Controllers/
│   ├── Api/          # Satu controller per fitur (lihat tabel)
│   └── Concerns/     # RequiresAdmin: pemeriksaan akses Super Admin
├── Http/Middleware/
│   └── RiskOwnerOnly.php  # Super Admin hanya dapat membaca data risiko
├── Models/           # Model database; toFrontendArray() menentukan bentuk JSON ke frontend
└── Services/
    ├── ReportReadiness.php  # Syarat kelengkapan sebelum laporan diajukan
    ├── RiskEngine.php       # Matriks, skor, dan tingkat risiko
    └── SimariService.php    # Hak akses unit, kunci laporan, audit log, notifikasi
database/migrations/  # Struktur tabel
database/seeders/     # Data awal/demo
routes/api.php        # Daftar semua endpoint
tests/                # Unit dan Feature test
```

## Mencari sumber error

| Fitur | Endpoint | Controller |
|---|---|---|
| Login, profil, kata sandi | `/auth/*` | `AuthController` |
| Data awal aplikasi | `/bootstrap` | `BootstrapController` |
| Konteks risiko | `/contexts` | `ContextController` |
| Risk register, analisis, evaluasi, RCA | `/risks/*` | `RiskController` |
| Rencana tindak pengendalian | `/rtps/*` | `RtpController` |
| Monitoring progres | `/monitoring/*` | `MonitoringController` |
| Keterjadian risiko | `/incidents/*` | `IncidentController` |
| Lampiran | `/attachments/*` | `AttachmentController` |
| Laporan divisi dan pemeriksaan | `/reports/*` | `ReportController` |
| Konsolidasi | `/consolidations/*` | `ConsolidationController` |
| Organisasi | `/organizations/*` | `OrganizationController` |
| Pengguna | `/users/*` | `UserController` |
| Periode | `/periods/*` | `PeriodController` |
| Pengajuan buka kunci triwulan | `/unlock-requests/*` | `UnlockRequestController` |
| Master data (kriteria) | `/master-criteria/*` | `MasterCriteriaController` |
| Pengaturan | `/settings` | `SettingController` |
| Notifikasi | `/notifications/*` | `NotificationController` |
| Audit trail | `/audit-logs/*` | `AuditLogController` |

Detail error server tercatat di `storage/logs/laravel.log`.
