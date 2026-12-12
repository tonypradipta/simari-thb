# Backend SIMARI THB

REST API Laravel 10. Cara instalasi ada di [README utama](../README.md).

## Struktur

```text
app/
├── Http/Controllers/
│   ├── Api/          # Satu controller per fitur (lihat tabel)
│   └── Concerns/     # RequiresAdmin: pemeriksaan akses Super Admin
├── Models/           # Model database; toFrontendArray() menentukan bentuk JSON ke frontend
└── Services/
    ├── RiskEngine.php     # Matriks, skor, dan tingkat risiko
    └── SimariService.php  # Hak akses unit, kunci laporan, audit log, notifikasi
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
| Monitoring progres | `/monitoring` | `MonitoringController` |
| Keterjadian risiko | `/incidents/*` | `IncidentController` |
| Lampiran | `/attachments/*` | `AttachmentController` |
| Laporan divisi dan pemeriksaan | `/reports/*` | `ReportController` |
| Konsolidasi | `/consolidations/*` | `ConsolidationController` |
| Organisasi | `/organizations/*` | `OrganizationController` |
| Pengguna | `/users/*` | `UserController` |
| Periode | `/periods/*` | `PeriodController` |
| Master data | `/master-versions` | `MasterVersionController` |
| Pengaturan | `/settings` | `SettingController` |
| Notifikasi | `/notifications/*` | `NotificationController` |
| Audit trail | `/audit-logs/*` | `AuditLogController` |

Detail error server tercatat di `storage/logs/laravel.log`.
