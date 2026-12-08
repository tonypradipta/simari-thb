<?php

namespace Database\Seeders;

use App\Models\AppNotification;
use App\Models\Attachment;
use App\Models\AuditLog;
use App\Models\ConsolidationBatch;
use App\Models\MasterVersion;
use App\Models\MonitoringEntry;
use App\Models\Organization;
use App\Models\Period;
use App\Models\Risk;
use App\Models\RiskContext;
use App\Models\Rtp;
use App\Models\SystemSetting;
use App\Models\UnitReport;
use App\Models\User;
use App\Services\RiskEngine;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class SimariSeeder extends Seeder
{
    public function run(): void
    {
        $reportingUnits = [
            'bag-sekper',
            'bag-umum',
            'bag-keu',
            'bag-hublang',
            'bag-perencana',
            'bag-produksi',
            'bag-distribusi',
            'bag-spi',
            'bag-litbang',
            'cab-srt',
            'cab-kbt',
        ];

        $orgs = [
            // Puncak Perusahaan & Direksi
            ['id' => 'org-root', 'code' => 'PDAM-THB', 'name' => 'Perumda Air Minum Tirta Hita Buleleng', 'type' => 'perusahaan', 'parent_id' => null, 'active' => true],
            ['id' => 'dir-utama', 'code' => 'DIR-UT', 'name' => 'Direktur Utama', 'type' => 'bidang', 'parent_id' => 'org-root', 'active' => true],
            ['id' => 'dir-umum', 'code' => 'DIR-UM', 'name' => 'Direktur Umum', 'type' => 'bidang', 'parent_id' => 'dir-utama', 'active' => true],
            ['id' => 'dir-teknik', 'code' => 'DIR-TK', 'name' => 'Direktur Teknik', 'type' => 'bidang', 'parent_id' => 'dir-utama', 'active' => true],

            // Unit di bawah Direktur Utama
            ['id' => 'bag-sekper', 'code' => 'SKP', 'name' => 'Sekretaris Perusahaan', 'type' => 'bagian', 'parent_id' => 'dir-utama', 'active' => true],
            ['id' => 'sub-skp-protokol', 'code' => 'SKP-SP', 'name' => 'Sub Bidang Sekretariat & Protokol', 'type' => 'seksi', 'parent_id' => 'bag-sekper', 'active' => true],
            ['id' => 'sub-skp-hukum', 'code' => 'SKP-HK', 'name' => 'Sub Bidang Hukum dan Tata Kelola', 'type' => 'seksi', 'parent_id' => 'bag-sekper', 'active' => true],
            ['id' => 'sub-skp-humas', 'code' => 'SKP-HM', 'name' => 'Sub Bidang Humas & Pengelola Informasi Dokumentasi', 'type' => 'seksi', 'parent_id' => 'bag-sekper', 'active' => true],

            ['id' => 'bag-spi', 'code' => 'SPI', 'name' => 'SPI', 'type' => 'bagian', 'parent_id' => 'dir-utama', 'active' => true],
            ['id' => 'sub-spi-adm', 'code' => 'SPI-AK', 'name' => 'Sub Bidang PI Administrasi & Keuangan', 'type' => 'seksi', 'parent_id' => 'bag-spi', 'active' => true],
            ['id' => 'sub-spi-tek', 'code' => 'SPI-TT', 'name' => 'Sub Bidang PI Teknik & Teknologi Sistem Informasi', 'type' => 'seksi', 'parent_id' => 'bag-spi', 'active' => true],

            ['id' => 'bid-cabang', 'code' => 'CBG', 'name' => 'Cabang', 'type' => 'cabang', 'parent_id' => 'dir-utama', 'active' => true],
            ['id' => 'sub-cb-adm', 'code' => 'CBG-AK', 'name' => 'Sub Bidang Administrasi & Keuangan', 'type' => 'seksi', 'parent_id' => 'bid-cabang', 'active' => true],
            ['id' => 'sub-cb-tek', 'code' => 'CBG-TK', 'name' => 'Sub Bidang Teknik', 'type' => 'seksi', 'parent_id' => 'bid-cabang', 'active' => true],
            ['id' => 'sub-cb-unit', 'code' => 'CBG-UN', 'name' => 'Unit', 'type' => 'seksi', 'parent_id' => 'bid-cabang', 'active' => true],
            ['id' => 'cab-srt', 'code' => 'CSR', 'name' => 'Cabang Seririt', 'type' => 'cabang', 'parent_id' => 'bid-cabang', 'active' => true],
            ['id' => 'cab-kbt', 'code' => 'CKB', 'name' => 'Cabang Kubutambahan', 'type' => 'cabang', 'parent_id' => 'bid-cabang', 'active' => true],

            ['id' => 'bag-litbang', 'code' => 'LTB', 'name' => 'Penelitian & Pengembangan', 'type' => 'bagian', 'parent_id' => 'dir-utama', 'active' => true],
            ['id' => 'sub-ltb-renstra', 'code' => 'LTB-RB', 'name' => 'Sub Bidang Renstra dan Pengembangan Bisnis', 'type' => 'seksi', 'parent_id' => 'bag-litbang', 'active' => true],
            ['id' => 'sub-ltb-tsi', 'code' => 'LTB-TI', 'name' => 'Sub Bidang Pengembangan & Teknologi Sistem Informasi', 'type' => 'seksi', 'parent_id' => 'bag-litbang', 'active' => true],

            // Bidang di bawah Direktur Umum
            ['id' => 'bag-umum', 'code' => 'UMM', 'name' => 'Bidang Umum', 'type' => 'bagian', 'parent_id' => 'dir-umum', 'active' => true],
            ['id' => 'sub-umm-kepeg', 'code' => 'UMM-KP', 'name' => 'Sub Bidang Kepegawaian', 'type' => 'seksi', 'parent_id' => 'bag-umum', 'active' => true],
            ['id' => 'sub-umm-rt', 'code' => 'UMM-RT', 'name' => 'Sub Bidang Rumah Tangga & Pengamanan', 'type' => 'seksi', 'parent_id' => 'bag-umum', 'active' => true],
            ['id' => 'sub-umm-gudang', 'code' => 'UMM-GD', 'name' => 'Sub Bidang Gudang & Adm Pengadaan', 'type' => 'seksi', 'parent_id' => 'bag-umum', 'active' => true],

            ['id' => 'bag-keu', 'code' => 'KEU', 'name' => 'Bidang Keuangan', 'type' => 'bagian', 'parent_id' => 'dir-umum', 'active' => true],
            ['id' => 'sub-keu-akt', 'code' => 'KEU-AK', 'name' => 'Sub Bidang Akuntansi', 'type' => 'seksi', 'parent_id' => 'bag-keu', 'active' => true],
            ['id' => 'sub-keu-angg', 'code' => 'KEU-AA', 'name' => 'Sub Bidang Anggaran dan Aset', 'type' => 'seksi', 'parent_id' => 'bag-keu', 'active' => true],
            ['id' => 'sub-keu-kas', 'code' => 'KEU-KP', 'name' => 'Sub Bidang Kas & Penagihan', 'type' => 'seksi', 'parent_id' => 'bag-keu', 'active' => true],

            ['id' => 'bag-hublang', 'code' => 'HBL', 'name' => 'Bidang Hubungan Pelanggan', 'type' => 'bagian', 'parent_id' => 'dir-umum', 'active' => true],
            ['id' => 'sub-hbl-plg', 'code' => 'HBL-PL', 'name' => 'Sub Bidang Pelanggan', 'type' => 'seksi', 'parent_id' => 'bag-hublang', 'active' => true],
            ['id' => 'sub-hbl-sb', 'code' => 'HBL-SB', 'name' => 'Sub Bidang Sambungan Baru', 'type' => 'seksi', 'parent_id' => 'bag-hublang', 'active' => true],
            ['id' => 'sub-hbl-meter', 'code' => 'HBL-PM', 'name' => 'Sub Bidang Pembaca Meter', 'type' => 'seksi', 'parent_id' => 'bag-hublang', 'active' => true],

            // Bidang di bawah Direktur Teknik
            ['id' => 'bag-perencana', 'code' => 'PRT', 'name' => 'Bidang Perencana Teknik', 'type' => 'bagian', 'parent_id' => 'dir-teknik', 'active' => true],
            ['id' => 'sub-prt-rencana', 'code' => 'PRT-PT', 'name' => 'Sub Bidang Perencana Teknik', 'type' => 'seksi', 'parent_id' => 'bag-perencana', 'active' => true],
            ['id' => 'sub-prt-pengawas', 'code' => 'PRT-PW', 'name' => 'Sub Bidang Pengawas Teknik', 'type' => 'seksi', 'parent_id' => 'bag-perencana', 'active' => true],
            ['id' => 'sub-prt-rpam', 'code' => 'PRT-RP', 'name' => 'Sub Bidang Rencana Pengamanan Air Minum', 'type' => 'seksi', 'parent_id' => 'bag-perencana', 'active' => true],

            ['id' => 'bag-distribusi', 'code' => 'DST', 'name' => 'Bidang Transmisi & Distribusi', 'type' => 'bagian', 'parent_id' => 'dir-teknik', 'active' => true],
            ['id' => 'sub-dst-trans', 'code' => 'DST-TD', 'name' => 'Sub Bidang Transmisi & Distribusi', 'type' => 'seksi', 'parent_id' => 'bag-distribusi', 'active' => true],
            ['id' => 'sub-dst-meter', 'code' => 'DST-MA', 'name' => 'Sub Bidang Meter Air', 'type' => 'seksi', 'parent_id' => 'bag-distribusi', 'active' => true],
            ['id' => 'sub-dst-nrw', 'code' => 'DST-NRW', 'name' => 'Sub Bidang Pengendalian Kehilangan Air', 'type' => 'seksi', 'parent_id' => 'bag-distribusi', 'active' => true],

            ['id' => 'bag-produksi', 'code' => 'PRD', 'name' => 'Bidang Produksi', 'type' => 'bagian', 'parent_id' => 'dir-teknik', 'active' => true],
            ['id' => 'sub-prd-prod', 'code' => 'PRD-PR', 'name' => 'Sub Bidang Produksi', 'type' => 'seksi', 'parent_id' => 'bag-produksi', 'active' => true],
            ['id' => 'sub-prd-me', 'code' => 'PRD-ME', 'name' => 'Sub Bidang Mekanikal & Elektrikal', 'type' => 'seksi', 'parent_id' => 'bag-produksi', 'active' => true],
            ['id' => 'sub-prd-lab', 'code' => 'PRD-LB', 'name' => 'Sub Bidang Lab', 'type' => 'seksi', 'parent_id' => 'bag-produksi', 'active' => true],
        ];

        // Bersihkan seksi/unit lama terlebih dahulu agar kode (mis. DST-NRW) tidak bentrok
        foreach (['sek-jaringan', 'sek-nrw', 'srt-pelayanan', 'kbt-pelayanan'] as $obsoleteLeafId) {
            $hasRefs = User::where('org_id', $obsoleteLeafId)->exists()
                || Risk::where('org_id', $obsoleteLeafId)->exists()
                || Attachment::where('org_id', $obsoleteLeafId)->exists();
            if (!$hasRefs) {
                Organization::where('id', $obsoleteLeafId)->delete();
            }
        }

        $orgCodeMap = [];
        foreach ($orgs as $org) {
            $org['is_reporting_unit'] = in_array($org['id'], $reportingUnits, true);
            $orgCodeMap[$org['id']] = $org['code'];
            Organization::updateOrCreate(['id' => $org['id']], $org);
        }

        // Bersihkan bidang lama setelah unit di bawahnya dipindahkan ke Direksi baru
        foreach (['bid-staf', 'bid-adm', 'bid-tek'] as $obsoleteId) {
            $hasRefs = User::where('org_id', $obsoleteId)->exists()
                || Risk::where('org_id', $obsoleteId)->exists()
                || Attachment::where('org_id', $obsoleteId)->exists();
            if (!$hasRefs) {
                Organization::where('id', $obsoleteId)->delete();
            }
        }

        $defaultPassword = Hash::make('password123');
        $users = [
            ['id' => 'u-admin', 'nip' => '', 'name' => 'Super Admin', 'email' => 'litbang@thb.id', 'role' => 'superadmin', 'org_id' => 'bag-litbang', 'position' => 'Koordinator Manajemen Risiko', 'active' => true, 'last_login' => '2026-03-11T08:12:00'],
            ['id' => 'u-dst', 'nip' => '19820605 200801 2 007', 'name' => 'Ni Made Sri Wahyuni', 'email' => 'distribusi@thb.id', 'role' => 'user', 'org_id' => 'bag-distribusi', 'position' => 'Kepala Bidang Transmisi & Distribusi', 'active' => true, 'last_login' => '2026-03-12T07:45:00'],
            ['id' => 'u-keu', 'nip' => '19800114 200601 1 002', 'name' => 'Komang Adi Saputra', 'email' => 'keuangan@thb.id', 'role' => 'user', 'org_id' => 'bag-keu', 'position' => 'Kepala Bidang Keuangan', 'active' => true, 'last_login' => '2026-03-09T09:00:00'],
            ['id' => 'u-prd', 'nip' => '19790218 200501 1 004', 'name' => 'Made Wira Dharma', 'email' => 'produksi@thb.id', 'role' => 'user', 'org_id' => 'bag-produksi', 'position' => 'Kepala Bidang Produksi', 'active' => true, 'last_login' => null],
            ['id' => 'u-hbl', 'nip' => '19840730 200901 2 005', 'name' => 'Kadek Yuliani', 'email' => 'hublang@thb.id', 'role' => 'user', 'org_id' => 'bag-hublang', 'position' => 'Kepala Bidang Hubungan Pelanggan', 'active' => true, 'last_login' => null],
            ['id' => 'u-umm', 'nip' => '19810309 200701 1 006', 'name' => 'Wayan Sudarsana', 'email' => 'umum@thb.id', 'role' => 'user', 'org_id' => 'bag-umum', 'position' => 'Kepala Bidang Umum', 'active' => true, 'last_login' => null],
            ['id' => 'u-skp', 'nip' => '19850121 201001 2 008', 'name' => 'Putu Eka Pratiwi', 'email' => 'sekper@thb.id', 'role' => 'user', 'org_id' => 'bag-sekper', 'position' => 'Sekretaris Perusahaan', 'active' => true, 'last_login' => null],
            ['id' => 'u-prt', 'nip' => '19830511 200801 1 009', 'name' => 'Gede Agus Mahendra', 'email' => 'perencana@thb.id', 'role' => 'user', 'org_id' => 'bag-perencana', 'position' => 'Kepala Bidang Perencana Teknik', 'active' => true, 'last_login' => null],
            ['id' => 'u-srt', 'nip' => '19870827 201101 1 010', 'name' => 'Ketut Budiarta', 'email' => 'seririt@thb.id', 'role' => 'user', 'org_id' => 'cab-srt', 'position' => 'Kepala Cabang Seririt', 'active' => true, 'last_login' => null],
            ['id' => 'u-kbt', 'nip' => '19880315 201201 2 012', 'name' => 'Ni Wayan Sukerti', 'email' => 'kubutambahan@thb.id', 'role' => 'user', 'org_id' => 'cab-kbt', 'position' => 'Kepala Cabang Kubutambahan', 'active' => true, 'last_login' => null],
            ['id' => 'u-spi', 'nip' => '19770903 200401 1 001', 'name' => 'I Nyoman Suarjana', 'email' => 'spi@thb.id', 'role' => 'user', 'org_id' => 'bag-spi', 'position' => 'Kepala SPI', 'active' => true, 'last_login' => null],
            ['id' => 'u-ltb', 'nip' => '19780412 200501 1 003', 'name' => 'I Gede Putu Arsana', 'email' => 'divisi.litbang@thb.id', 'role' => 'user', 'org_id' => 'bag-litbang', 'position' => 'Kepala Penelitian & Pengembangan', 'active' => true, 'last_login' => null],
        ];

        foreach ($users as $user) {
            $user['password'] = $defaultPassword;
            User::updateOrCreate(['id' => $user['id']], $user);
        }

        $periods = [
            ['id' => 'p-2026', 'name' => 'Periode Manajemen Risiko 2026', 'year' => 2026, 'type' => 'tahunan', 'label' => 'Tahunan', 'open_date' => '2026-01-05', 'close_date' => '2026-12-31', 'deadline' => '2026-03-31', 'status' => 'aktif', 'admin' => 'I Gede Putu Arsana'],
            ['id' => 'p-2026-s1', 'name' => 'Monitoring Semester I 2026', 'year' => 2026, 'type' => 'semester', 'label' => 'Semester I', 'open_date' => '2026-01-01', 'close_date' => '2026-06-30', 'deadline' => '2026-07-15', 'status' => 'aktif', 'admin' => 'Ni Luh Putu Ayu Lestari'],
            ['id' => 'p-2026-s2', 'name' => 'Monitoring Semester II 2026', 'year' => 2026, 'type' => 'semester', 'label' => 'Semester II', 'open_date' => '2026-07-01', 'close_date' => '2026-12-31', 'deadline' => '2027-01-15', 'status' => 'draft', 'admin' => 'Ni Luh Putu Ayu Lestari'],
            ['id' => 'p-2026-q1', 'name' => 'Pelaporan Triwulan I 2026', 'year' => 2026, 'type' => 'triwulan', 'label' => 'Triwulan I', 'open_date' => '2026-01-01', 'close_date' => '2026-03-31', 'deadline' => '2026-04-10', 'status' => 'aktif', 'admin' => 'Ni Luh Putu Ayu Lestari'],
            ['id' => 'p-2026-q2', 'name' => 'Pelaporan Triwulan II 2026', 'year' => 2026, 'type' => 'triwulan', 'label' => 'Triwulan II', 'open_date' => '2026-04-01', 'close_date' => '2026-06-30', 'deadline' => '2026-07-10', 'status' => 'draft', 'admin' => 'Ni Luh Putu Ayu Lestari'],
            ['id' => 'p-2026-q3', 'name' => 'Pelaporan Triwulan III 2026', 'year' => 2026, 'type' => 'triwulan', 'label' => 'Triwulan III', 'open_date' => '2026-07-01', 'close_date' => '2026-09-30', 'deadline' => '2026-10-10', 'status' => 'draft', 'admin' => 'Ni Luh Putu Ayu Lestari'],
            ['id' => 'p-2026-q4', 'name' => 'Pelaporan Triwulan IV 2026', 'year' => 2026, 'type' => 'triwulan', 'label' => 'Triwulan IV', 'open_date' => '2026-10-01', 'close_date' => '2026-12-31', 'deadline' => '2027-01-10', 'status' => 'draft', 'admin' => 'Ni Luh Putu Ayu Lestari'],
            ['id' => 'p-2025', 'name' => 'Periode Manajemen Risiko 2025', 'year' => 2025, 'type' => 'tahunan', 'label' => 'Tahunan', 'open_date' => '2025-01-06', 'close_date' => '2025-12-31', 'deadline' => '2025-03-31', 'status' => 'ditutup', 'admin' => 'I Gede Putu Arsana'],
        ];

        foreach ($periods as $period) {
            Period::updateOrCreate(['id' => $period['id']], $period);
        }

        $makeAssessment = function (string $stage, int $l, int $i, string $date, bool $fgd = false): array {
            $res = RiskEngine::assess($l, $i);
            $data = [
                'stage' => $stage,
                'likelihood' => $l,
                'impact' => $i,
                'score' => $res['score'],
                'level' => $res['level'],
                'date' => $date,
                'method' => $fgd ? 'fgd' : 'langsung',
                'policyVersion' => RiskEngine::POLICY_VERSION,
            ];
            if ($fgd) {
                $data['fgd'] = [
                    'date' => $date,
                    'notes' => 'FGD dihadiri pemilik risiko dan staf terkait. Skor akhir ditetapkan dengan modus.',
                    'respondents' => [
                        ['name' => 'Responden 1', 'likelihood' => $l, 'impact' => $i],
                        ['name' => 'Responden 2', 'likelihood' => $l, 'impact' => $i],
                        ['name' => 'Responden 3', 'likelihood' => max(1, $l - 1), 'impact' => $i],
                        ['name' => 'Responden 4', 'likelihood' => $l, 'impact' => min(5, $i + 1)],
                        ['name' => 'Responden 5', 'likelihood' => $l, 'impact' => $i],
                        ['name' => 'Responden 6', 'likelihood' => min(5, $l + 1), 'impact' => $i],
                    ],
                ];
            }
            return $data;
        };

        $riskSeeds = [
            ['org' => 'bag-distribusi', 'cat' => 'Risiko Operasional', 'event' => 'Gangguan distribusi air kepada pelanggan', 'cause' => 'Kebocoran pipa transmisi akibat usia pipa melebihi umur teknis', 'causeType' => 'C', 'impact' => 'Pelanggan tidak menerima suplai air lebih dari 24 jam dan meningkatnya pengaduan', 'objective' => 'Meningkatkan kontinuitas layanan 24 jam', 'process' => 'Distribusi air bersih', 'stakeholders' => 'Pelanggan, Bagian Hubungan Langganan', 'owner' => 'Ni Made Sri Wahyuni', 'inh' => [4, 4], 'res' => [3, 4]],
            ['org' => 'bag-distribusi', 'cat' => 'Risiko Kinerja', 'event' => 'Keterlambatan penyelesaian pekerjaan pemeliharaan jaringan', 'cause' => 'Keterbatasan material dan jumlah tenaga teknisi lapangan', 'causeType' => 'C', 'impact' => 'Target pemeliharaan triwulanan tidak tercapai', 'objective' => 'Menjaga keandalan jaringan distribusi', 'process' => 'Pemeliharaan jaringan', 'stakeholders' => 'Bagian Umum, Bagian Perencana Teknik', 'owner' => 'Ni Made Sri Wahyuni', 'inh' => [4, 3], 'res' => [3, 3]],
            ['org' => 'bag-distribusi', 'cat' => 'Risiko Aset', 'event' => 'Kerusakan aset infrastruktur distribusi', 'cause' => 'Pekerjaan galian pihak ketiga tanpa koordinasi', 'causeType' => 'UC', 'impact' => 'Kerugian aset dan biaya perbaikan tidak terencana', 'objective' => 'Mengamankan aset jaringan', 'process' => 'Pengamanan aset jaringan', 'stakeholders' => 'Pemerintah daerah, kontraktor', 'owner' => 'Ni Made Sri Wahyuni', 'inh' => [3, 4], 'res' => [2, 4]],
            ['org' => 'bag-distribusi', 'cat' => 'Risiko Keuangan', 'event' => 'Tingkat kehilangan air (NRW) melebihi target', 'cause' => 'Meter pelanggan tidak akurat dan sambungan ilegal', 'causeType' => 'C', 'impact' => 'Pendapatan air tidak tertagih dan efisiensi menurun', 'objective' => 'Menurunkan NRW menjadi < 25%', 'process' => 'Pengendalian kehilangan air', 'stakeholders' => 'Bagian Keuangan, Bagian Hubungan Langganan', 'owner' => 'Ni Made Sri Wahyuni', 'inh' => [5, 4], 'res' => [4, 4]],
            ['org' => 'bag-distribusi', 'cat' => 'Risiko Keselamatan Kerja (K3)', 'event' => 'Kecelakaan kerja saat perbaikan pipa di jalan raya', 'cause' => 'Penggunaan APD dan rambu kerja belum konsisten', 'causeType' => 'C', 'impact' => 'Cedera pekerja dan terhentinya pekerjaan', 'objective' => 'Zero accident', 'process' => 'Perbaikan kebocoran', 'stakeholders' => 'Pekerja lapangan, pengguna jalan', 'owner' => 'Ni Made Sri Wahyuni', 'inh' => [2, 4], 'res' => [1, 4]],
            ['org' => 'bag-distribusi', 'cat' => 'Risiko Fraud/Korupsi', 'event' => 'Penyalahgunaan material pipa untuk kepentingan pribadi', 'cause' => 'Pencatatan keluar-masuk material gudang lapangan belum terintegrasi', 'causeType' => 'C', 'impact' => 'Kerugian keuangan dan potensi proses hukum', 'objective' => 'Tata kelola aset yang akuntabel', 'process' => 'Pengelolaan material lapangan', 'stakeholders' => 'Bagian Umum, SPI', 'owner' => 'Ni Made Sri Wahyuni', 'inh' => [2, 3], 'res' => [2, 2], 'fraud' => true],
            ['org' => 'bag-keu', 'cat' => 'Risiko Keuangan', 'event' => 'Keterlambatan penagihan rekening pelanggan', 'cause' => 'Proses rekonsiliasi pembayaran dari mitra loket memerlukan waktu lama', 'causeType' => 'C', 'impact' => 'Arus kas operasional terganggu', 'objective' => 'Efektivitas penagihan ≥ 95%', 'process' => 'Penagihan dan penerimaan', 'stakeholders' => 'Mitra loket, pelanggan', 'owner' => 'Komang Adi Saputra', 'inh' => [4, 3], 'res' => [3, 3]],
            ['org' => 'bag-keu', 'cat' => 'Risiko Fraud/Korupsi', 'event' => 'Manipulasi pencatatan penerimaan kas loket', 'cause' => 'Pemisahan fungsi kasir dan pencatat belum memadai', 'causeType' => 'C', 'impact' => 'Kerugian keuangan dan reputasi perusahaan', 'objective' => 'Pengelolaan keuangan yang akuntabel', 'process' => 'Penerimaan kas', 'stakeholders' => 'SPI, auditor eksternal', 'owner' => 'Komang Adi Saputra', 'inh' => [2, 5], 'res' => [1, 5], 'fraud' => true],
            ['org' => 'bag-keu', 'cat' => 'Risiko Kepatuhan', 'event' => 'Keterlambatan penyampaian laporan keuangan kepada KPM', 'cause' => 'Penutupan buku bulanan bergantung pada data unit lain', 'causeType' => 'C', 'impact' => 'Teguran tertulis dari pemilik modal', 'objective' => 'Pelaporan keuangan tepat waktu', 'process' => 'Pelaporan keuangan', 'stakeholders' => 'Pemerintah Kabupaten Buleleng', 'owner' => 'Komang Adi Saputra', 'inh' => [3, 3], 'res' => [2, 3]],
            ['org' => 'bag-umum', 'cat' => 'Risiko Operasional', 'event' => 'Ketidaksesuaian pencatatan persediaan', 'cause' => 'Stock opname belum dilakukan secara berkala', 'causeType' => 'C', 'impact' => 'Kekurangan material saat dibutuhkan', 'objective' => 'Ketersediaan material yang andal', 'process' => 'Pengelolaan gudang', 'stakeholders' => 'Bagian Distribusi, Bagian Produksi', 'owner' => 'Wayan Sudarsana', 'inh' => [3, 3], 'res' => [2, 3]],
            ['org' => 'bag-umum', 'cat' => 'Risiko SDM', 'event' => 'Kekurangan tenaga teknis bersertifikat', 'cause' => 'Banyak pegawai teknis memasuki masa pensiun', 'causeType' => 'UC', 'impact' => 'Kualitas pekerjaan teknis menurun', 'objective' => 'SDM yang kompeten', 'process' => 'Pengelolaan SDM', 'stakeholders' => 'Seluruh bagian teknis', 'owner' => 'Wayan Sudarsana', 'inh' => [3, 4], 'res' => [3, 3]],
            ['org' => 'bag-produksi', 'cat' => 'Risiko Operasional', 'event' => 'Penurunan debit air baku pada musim kemarau', 'cause' => 'Perubahan iklim dan alih fungsi lahan daerah tangkapan air', 'causeType' => 'UC', 'impact' => 'Kapasitas produksi turun hingga 30%', 'objective' => 'Menjamin kuantitas air baku', 'process' => 'Produksi air bersih', 'stakeholders' => 'Pelanggan, Pemerintah daerah', 'owner' => 'Made Wira Dharma', 'inh' => [4, 5], 'res' => [4, 4]],
            ['org' => 'bag-produksi', 'cat' => 'Risiko HSSE', 'event' => 'Kualitas air produksi tidak memenuhi baku mutu', 'cause' => 'Kekeruhan air baku tinggi saat musim hujan', 'causeType' => 'UC', 'impact' => 'Keluhan pelanggan dan sanksi dari Dinas Kesehatan', 'objective' => 'Air memenuhi standar Permenkes', 'process' => 'Pengolahan air', 'stakeholders' => 'Dinas Kesehatan, pelanggan', 'owner' => 'Made Wira Dharma', 'inh' => [3, 5], 'res' => [2, 5]],
            ['org' => 'bag-hublang', 'cat' => 'Risiko Reputasi', 'event' => 'Meningkatnya pengaduan pelanggan di media sosial', 'cause' => 'Respons penanganan pengaduan melebihi SLA', 'causeType' => 'C', 'impact' => 'Pemberitaan negatif di media regional', 'objective' => 'Kepuasan pelanggan ≥ 80%', 'process' => 'Penanganan pengaduan', 'stakeholders' => 'Pelanggan, media', 'owner' => 'Kadek Yuliani', 'inh' => [4, 3], 'res' => [3, 3]],
            ['org' => 'bag-hublang', 'cat' => 'Risiko Operasional', 'event' => 'Kesalahan pembacaan meter pelanggan', 'cause' => 'Pencatatan manual dan rute baca meter terlalu luas', 'causeType' => 'C', 'impact' => 'Tagihan tidak akurat dan keberatan pelanggan', 'objective' => 'Akurasi baca meter ≥ 98%', 'process' => 'Pembacaan meter', 'stakeholders' => 'Pelanggan', 'owner' => 'Kadek Yuliani', 'inh' => [4, 2], 'res' => [3, 2]],
            ['org' => 'bag-sekper', 'cat' => 'Risiko Legal/Hukum', 'event' => 'Gugatan atas perjanjian kerja sama yang belum diperbarui', 'cause' => 'Monitoring masa berlaku perjanjian belum tersistem', 'causeType' => 'C', 'impact' => 'Gugatan perdata dan kerugian', 'objective' => 'Kepastian hukum kerja sama', 'process' => 'Administrasi perjanjian', 'stakeholders' => 'Mitra kerja sama', 'owner' => 'Putu Eka Pratiwi', 'inh' => [2, 4], 'res' => [1, 4]],
            ['org' => 'bag-perencana', 'cat' => 'Risiko Strategis', 'event' => 'Proyek pengembangan SPAM tidak selesai sesuai jadwal', 'cause' => 'Perubahan desain dan pembebasan lahan', 'causeType' => 'UC', 'impact' => 'Target cakupan layanan tidak tercapai', 'objective' => 'Cakupan layanan 85% tahun 2027', 'process' => 'Perencanaan investasi', 'stakeholders' => 'Direksi, Pemerintah daerah', 'owner' => 'Gede Agus Mahendra', 'inh' => [3, 4], 'res' => [3, 3]],
            ['org' => 'cab-srt', 'cat' => 'Risiko Operasional', 'event' => 'Gangguan pompa booster di wilayah layanan Seririt', 'cause' => 'Fluktuasi tegangan listrik PLN', 'causeType' => 'UC', 'impact' => 'Tekanan air rendah di wilayah dataran tinggi', 'objective' => 'Kontinuitas layanan cabang', 'process' => 'Operasional pompa', 'stakeholders' => 'Pelanggan Cabang Seririt, PLN', 'owner' => 'Ketut Budiarta', 'inh' => [4, 3], 'res' => [3, 2]],
            ['org' => 'cab-kbt', 'cat' => 'Risiko Kepatuhan', 'event' => 'Ketidakpatuhan terhadap prosedur operasional', 'cause' => 'Sosialisasi SOP baru belum menyeluruh', 'causeType' => 'C', 'impact' => 'Temuan audit internal berulang', 'objective' => 'Kepatuhan SOP 100%', 'process' => 'Pelayanan cabang', 'stakeholders' => 'SPI, pegawai cabang', 'owner' => 'Ni Wayan Sukerti', 'inh' => [3, 2], 'res' => [2, 2]],
            ['org' => 'bag-spi', 'cat' => 'Risiko Kebijakan', 'event' => 'Rekomendasi hasil audit internal tidak ditindaklanjuti tepat waktu', 'cause' => 'Belum ada mekanisme pemantauan tindak lanjut terintegrasi', 'causeType' => 'C', 'impact' => 'Kelemahan pengendalian berulang', 'objective' => 'Tindak lanjut rekomendasi 100%', 'process' => 'Audit internal', 'stakeholders' => 'Direksi, seluruh unit', 'owner' => 'I Nyoman Suarjana', 'inh' => [3, 3], 'res' => [2, 3]],
            ['org' => 'bag-distribusi', 'year' => 2025, 'cat' => 'Risiko Operasional', 'event' => 'Gangguan distribusi air saat perbaikan jaringan utama', 'cause' => 'Tidak tersedia jalur bypass', 'causeType' => 'C', 'impact' => 'Gangguan layanan > 24 jam', 'objective' => 'Kontinuitas layanan', 'process' => 'Distribusi air bersih', 'stakeholders' => 'Pelanggan', 'owner' => 'Ni Made Sri Wahyuni', 'inh' => [4, 5], 'res' => [3, 4]],
            ['org' => 'bag-keu', 'year' => 2025, 'cat' => 'Risiko Keuangan', 'event' => 'Piutang pelanggan tak tertagih meningkat', 'cause' => 'Penertiban pelanggan menunggak belum optimal', 'causeType' => 'C', 'impact' => 'Kerugian piutang', 'objective' => 'Kolektibilitas piutang', 'process' => 'Penagihan', 'stakeholders' => 'Pelanggan', 'owner' => 'Komang Adi Saputra', 'inh' => [4, 4], 'res' => [3, 3]],
            ['org' => 'bag-produksi', 'year' => 2025, 'cat' => 'Risiko Aset', 'event' => 'Kerusakan panel listrik IPA', 'cause' => 'Pemeliharaan preventif belum terjadwal', 'causeType' => 'C', 'impact' => 'Produksi terhenti', 'objective' => 'Keandalan instalasi', 'process' => 'Pemeliharaan IPA', 'stakeholders' => 'Bagian Umum', 'owner' => 'Made Wira Dharma', 'inh' => [3, 5], 'res' => [2, 4]],
        ];

        $counters = [];
        $seededRisks = [];
        foreach ($riskSeeds as $idx => $s) {
            $year = $s['year'] ?? 2026;
            $key = "{$s['org']}-{$year}";
            $counters[$key] = ($counters[$key] ?? 0) + 1;
            $n = str_pad((string) $counters[$key], 3, '0', STR_PAD_LEFT);
            $code = $orgCodeMap[$s['org']] ?? 'UNT';

            $inherent = $makeAssessment('inheren', $s['inh'][0], $s['inh'][1], "{$year}-02-1" . ($idx % 9), $idx % 3 === 0);
            $residual = isset($s['res']) ? $makeAssessment('residual', $s['res'][0], $s['res'][1], "{$year}-02-2" . ($idx % 9)) : null;
            $evaluated = $residual ?? $inherent;
            $needs = in_array($evaluated['level'], ['Sangat Tinggi', 'Tinggi', 'Sedang'], true) || !empty($s['fraud']);

            $riskData = [
                'id' => 'r-' . ($idx + 1),
                'number' => "R-{$code}-{$year}-{$n}",
                'org_id' => $s['org'],
                'year' => $year,
                'objective' => $s['objective'],
                'business_process' => $s['process'],
                'category' => $s['cat'],
                'event' => $s['event'],
                'cause' => $s['cause'],
                'cause_type' => $s['causeType'] ?? 'C',
                'impact_desc' => $s['impact'],
                'stakeholders' => $s['stakeholders'],
                'fraud_indicator' => !empty($s['fraud']),
                'owner' => $s['owner'],
                'status' => 'aktif',
                'controls' => [
                    ['id' => "c-{$idx}-1", 'type' => 'SOP', 'description' => "SOP {$s['process']} yang berlaku", 'effectiveness' => 'Efektif'],
                    ['id' => "c-{$idx}-2", 'type' => 'Monitoring Operasional', 'description' => 'Laporan harian dan rapat koordinasi mingguan', 'effectiveness' => ($idx % 2) ? 'Efektif' : 'Kurang Efektif'],
                ],
                'inherent' => $inherent,
                'residual' => $residual,
                'treated' => null,
                'evaluation' => ($idx % 5 === 4) ? null : [
                    'appetite' => $needs ? 'Memerlukan perlakuan risiko' : 'Dapat diterima tanpa mitigasi khusus, tetap dipantau',
                    'tolerance' => 'Toleransi mengikuti keputusan Direksi (menunggu konfirmasi)',
                    'priority' => ($idx % 6) + 1,
                    'decision' => $needs ? 'Perlu Perlakuan' : 'Diterima (Dipantau)',
                    'escalation' => $evaluated['level'] === 'Sangat Tinggi' ? 'Keputusan Tingkat Direksi' : 'Dikelola Pemilik Risiko',
                    'reason' => 'Sesuai selera risiko pada Pedoman Manajemen Risiko',
                    'responsible' => $s['owner'],
                    'notes' => '',
                    'date' => "{$year}-02-28",
                ],
                'rca' => ($idx % 4 === 0) ? [
                    'whys' => [
                        'Mengapa ' . mb_strtolower($s['event']) . '? ' . $s['cause'] . '.',
                        'Mengapa hal tersebut terjadi? Program peremajaan belum diprioritaskan dalam anggaran.',
                        'Mengapa belum diprioritaskan? Data kondisi aset belum lengkap sebagai dasar perencanaan.',
                    ],
                    'rootCause' => 'Data kondisi aset belum terdokumentasi lengkap sebagai dasar perencanaan.',
                    'fishbone' => [
                        'Manusia' => ['Jumlah teknisi terbatas'],
                        'Metode' => ['Belum ada jadwal pemeliharaan preventif'],
                        'Material' => ['Pipa melebihi umur teknis'],
                        'Mesin' => [],
                        'Lingkungan' => ['Tekanan lalu lintas di atas jalur pipa'],
                        'Pengukuran' => ['Data aset belum lengkap'],
                    ],
                    'status' => 'final',
                    'updatedAt' => "{$year}-02-15",
                ] : null,
                'occurrence' => ['semester1' => ($idx * 3) % 7, 'semester2' => $year === 2025 ? ($idx * 2) % 5 : 0],
                'created_at_iso' => "{$year}-01-2" . ($idx % 9),
                'updated_at_iso' => "{$year}-03-0" . (($idx % 9) + 1),
            ];

            Risk::updateOrCreate(['id' => $riskData['id']], $riskData);
            $seededRisks[] = $riskData;
        }

        $rtpStatuses = ['Berjalan', 'Selesai', 'Belum Dimulai', 'Terlambat', 'Berjalan', 'Selesai'];
        $seededRtps = [];
        foreach ($seededRisks as $i => $r) {
            $eval = $r['residual'] ?? $r['inherent'];
            $lvl = $eval['level'] ?? null;
            if (!$lvl || in_array($lvl, ['Rendah', 'Sangat Rendah'], true)) {
                if (!$r['fraud_indicator'] && $r['category'] !== 'Risiko Fraud/Korupsi') {
                    continue;
                }
            }
            $count = ($i % 3 === 0) ? 2 : 1;
            for ($k = 0; $k < $count; $k++) {
                $startMonth = ($i % 3) + 2;
                $endMonth = ($i % 4) + 5;
                $monthNames = [
                    1 => 'Januari', 2 => 'Februari', 3 => 'Maret', 4 => 'April',
                    5 => 'Mei', 6 => 'Juni', 7 => 'Juli', 8 => 'Agustus',
                    9 => 'September', 10 => 'Oktober', 11 => 'November', 12 => 'Desember',
                ];
                $rtp = [
                    'id' => 'rtp-' . ($i + 1) . '-' . ($k + 1),
                    'risk_id' => $r['id'],
                    'strategy' => $k === 0 ? 'Mengurangi Kemungkinan' : 'Mengurangi Dampak',
                    'description' => $k === 0
                        ? 'Penyusunan dan pelaksanaan program mitigasi untuk ' . mb_strtolower($r['event'])
                        : 'Penyiapan rencana kontinjensi dan komunikasi untuk ' . mb_strtolower($r['business_process']),
                    'output_indicator' => $k === 0 ? 'Dokumen program & laporan pelaksanaan' : 'SOP kontinjensi disahkan',
                    'target' => $monthNames[$startMonth] . ' - ' . $monthNames[$endMonth],
                    'pic' => $r['owner'],
                    'start_date' => "{$r['year']}-0{$startMonth}-01",
                    'end_date' => "{$r['year']}-0{$endMonth}-30",
                    'budget' => $k === 0 ? 'Rp' . (($i + 2) * 15) . '.000.000' : '-',
                    'expected_level' => 'Rendah',
                    'approval_ref' => 'ND/' . (100 + $i) . "/MR/{$r['year']}",
                    'status' => $r['year'] === 2025 ? 'Selesai' : $rtpStatuses[($i + $k) % count($rtpStatuses)],
                    '_org_id' => $r['org_id'],
                ];
                $saveRtp = $rtp;
                unset($saveRtp['_org_id']);
                Rtp::updateOrCreate(['id' => $saveRtp['id']], $saveRtp);
                $seededRtps[] = $rtp;
            }
        }

        $attNames = ['BA_Pemeliharaan_Jaringan.pdf', 'Foto_Perbaikan_Pipa.jpg', 'Laporan_Stock_Opname.xlsx', 'Notulen_FGD_Risiko.docx'];
        foreach (array_slice($seededRtps, 0, 4) as $i => $rtp) {
            $name = $attNames[$i];
            $ext = pathinfo($name, PATHINFO_EXTENSION);
            $mime = match ($ext) {
                'pdf' => 'application/pdf',
                'jpg' => 'image/jpeg',
                'xlsx' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                default => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            };
            Attachment::updateOrCreate(
                ['id' => 'att-' . ($i + 1)],
                [
                    'id' => 'att-' . ($i + 1),
                    'name' => $name,
                    'mime' => $mime,
                    'size' => 180000 + $i * 95000,
                    'description' => 'Bukti pelaksanaan kegiatan pengendalian',
                    'uploaded_at' => '2026-03-0' . ($i + 2) . 'T10:1' . $i . ':00',
                    'uploaded_by' => $rtp['pic'],
                    'risk_id' => $rtp['risk_id'],
                    'rtp_id' => $rtp['id'],
                    'org_id' => $rtp['_org_id'],
                ]
            );
        }

        $monIdx = 0;
        foreach ($seededRtps as $rtp) {
            if ($rtp['status'] === 'Belum Dimulai') {
                continue;
            }
            $monIdx++;
            $i = $monIdx - 1;
            MonitoringEntry::updateOrCreate(
                ['id' => 'mon-' . $monIdx],
                [
                    'id' => 'mon-' . $monIdx,
                    'rtp_id' => $rtp['id'],
                    'report_date' => preg_replace('/-01$/', '-25', $rtp['start_date']),
                    'actual_date' => $rtp['status'] === 'Selesai' ? $rtp['end_date'] : '',
                    'actual_result' => $rtp['status'] === 'Selesai' ? 'Kegiatan telah dilaksanakan sesuai rencana' : 'Pelaksanaan mencapai ±60% dari rencana',
                    'status' => $rtp['status'],
                    'obstacles' => $rtp['status'] === 'Terlambat' ? 'Pengadaan material mengalami keterlambatan dari penyedia' : '-',
                    'effectiveness' => $rtp['status'] === 'Selesai' ? 'Efektif' : 'Kurang Efektif',
                    'attachment_ids' => $i < 4 ? ['att-' . ($i + 1)] : [],
                    'by' => $rtp['pic'],
                ]
            );
        }

        $reportStatusSeed = [
            'bag-distribusi' => 'Draft',
            'bag-keu' => 'Diajukan',
            'bag-produksi' => 'Dalam Pemeriksaan',
            'bag-hublang' => 'Perlu Revisi',
            'bag-umum' => 'Disetujui',
            'bag-sekper' => 'Dikunci',
            'bag-perencana' => 'Diajukan Ulang',
            'cab-srt' => 'Dikunci',
            'cab-kbt' => 'Disetujui',
            'bag-spi' => 'Draft',
            'bag-litbang' => 'Draft',
        ];

        $checklistItems = [
            'Konteks manajemen risiko lengkap',
            'Pernyataan risiko terstruktur (peristiwa, penyebab, dampak)',
            'Penilaian inheren & residual menggunakan matriks resmi',
            'Evaluasi dan keputusan perlakuan terisi',
            'RTP tersedia untuk risiko yang memerlukan perlakuan',
            'Risiko fraud memiliki mitigasi',
            'Bukti pendukung monitoring dilampirkan',
        ];

        foreach ($reportingUnits as $orgId) {
            $status = $reportStatusSeed[$orgId];
            $reviewed = !in_array($status, ['Draft', 'Diajukan'], true);
            $checklist2026 = [];
            foreach ($checklistItems as $idx => $item) {
                $checklist2026[$item] = $reviewed && ($status !== 'Perlu Revisi' || $idx < 4);
            }
            $history2026 = $status === 'Draft' ? [] : [
                ['id' => "h-{$orgId}-1", 'ts' => '2026-03-02T09:30:00', 'by' => 'Pemilik Risiko', 'action' => 'Diajukan', 'note' => 'Pengajuan laporan periode 2026'],
            ];
            if ($reviewed) {
                $history2026[] = [
                    'id' => "h-{$orgId}-2",
                    'ts' => '2026-03-05T13:10:00',
                    'by' => 'I Gede Putu Arsana',
                    'action' => $status,
                    'note' => $status === 'Perlu Revisi' ? 'Perlu kelengkapan bukti' : 'Pemeriksaan laporan',
                ];
            }

            UnitReport::updateOrCreate(
                ['id' => "rep-{$orgId}-2026"],
                [
                    'id' => "rep-{$orgId}-2026",
                    'org_id' => $orgId,
                    'year' => 2026,
                    'status' => $status,
                    'submitted_at' => $status === 'Draft' ? null : '2026-03-0' . ((strlen($orgId) % 8) + 1) . 'T09:30:00',
                    'checklist' => $checklist2026,
                    'reviewer_notes' => $reviewed ? 'Telah diperiksa oleh Bagian Litbang.' : '',
                    'revision_comments' => $status === 'Perlu Revisi' ? 'Lengkapi bukti pendukung monitoring dan perbaiki rumusan penyebab risiko R-HBL-2026-002.' : '',
                    'history' => $history2026,
                    'changed_after_reopen' => false,
                ]
            );

            $checklist2025 = [];
            foreach ($checklistItems as $item) {
                $checklist2025[$item] = true;
            }
            UnitReport::updateOrCreate(
                ['id' => "rep-{$orgId}-2025"],
                [
                    'id' => "rep-{$orgId}-2025",
                    'org_id' => $orgId,
                    'year' => 2025,
                    'status' => 'Dikonsolidasikan',
                    'submitted_at' => '2025-03-20T09:00:00',
                    'checklist' => $checklist2025,
                    'reviewer_notes' => 'Laporan final 2025',
                    'revision_comments' => '',
                    'history' => [['id' => "h-{$orgId}-25", 'ts' => '2025-04-02T10:00:00', 'by' => 'I Gede Putu Arsana', 'action' => 'Dikonsolidasikan', 'note' => 'Batch KONS-2025-001']],
                    'changed_after_reopen' => false,
                ]
            );
        }

        ConsolidationBatch::updateOrCreate(
            ['id' => 'KONS-2025-001'],
            [
                'id' => 'KONS-2025-001',
                'year' => 2025,
                'org_ids' => $reportingUnits,
                'risk_count' => 3,
                'generated_at' => '2025-04-02T10:00:00',
                'by' => 'I Gede Putu Arsana',
                'flagged' => false,
            ]
        );

        $auditLogs = [
            ['id' => 'log-1', 'ts' => '2026-03-12T07:45:00', 'user_name' => 'Ni Made Sri Wahyuni', 'role' => 'user', 'action' => 'Login', 'record' => '-', 'prev' => '-', 'next' => '-', 'reason' => ''],
            ['id' => 'log-2', 'ts' => '2026-03-11T15:02:00', 'user_name' => 'Ni Made Sri Wahyuni', 'role' => 'user', 'action' => 'Perubahan Skor Risiko', 'record' => 'R-DST-2026-001 (Residual)', 'prev' => 'K4 x D4 = 19 (Tinggi)', 'next' => 'K3 x D4 = 17 (Tinggi)', 'reason' => 'Hasil FGD residual'],
            ['id' => 'log-3', 'ts' => '2026-03-10T10:20:00', 'user_name' => 'I Gede Putu Arsana', 'role' => 'superadmin', 'action' => 'Permintaan Revisi', 'record' => 'Laporan Bagian Hubungan Langganan 2026', 'prev' => 'Dalam Pemeriksaan', 'next' => 'Perlu Revisi', 'reason' => 'Bukti pendukung belum lengkap'],
            ['id' => 'log-4', 'ts' => '2026-03-09T09:00:00', 'user_name' => 'I Gede Putu Arsana', 'role' => 'superadmin', 'action' => 'Kunci Laporan', 'record' => 'Laporan Bagian Sekretariat Perusahaan 2026', 'prev' => 'Disetujui', 'next' => 'Dikunci', 'reason' => ''],
            ['id' => 'log-5', 'ts' => '2026-03-05T11:40:00', 'user_name' => 'Ni Luh Putu Ayu Lestari', 'role' => 'superadmin', 'action' => 'Perubahan Master Data', 'record' => 'Kriteria Dampak – Risiko Operasional', 'prev' => 'v0.9', 'next' => 'v1.0', 'reason' => 'Penyesuaian pedoman'],
            ['id' => 'log-6', 'ts' => '2026-01-05T08:00:00', 'user_name' => 'I Gede Putu Arsana', 'role' => 'superadmin', 'action' => 'Buat Data', 'record' => 'Periode Manajemen Risiko 2026', 'prev' => '-', 'next' => 'Aktif', 'reason' => ''],
            ['id' => 'log-7', 'ts' => '2025-04-02T10:00:00', 'user_name' => 'I Gede Putu Arsana', 'role' => 'superadmin', 'action' => 'Konsolidasi', 'record' => 'KONS-2025-001', 'prev' => '-', 'next' => '11 unit', 'reason' => ''],
        ];
        foreach ($auditLogs as $log) {
            AuditLog::updateOrCreate(['id' => $log['id']], $log);
        }

        $notifications = [
            ['id' => 'n-1', 'ts' => '2026-03-10T10:20:00', 'title' => 'Revisi diminta', 'body' => 'Laporan unit Anda memerlukan revisi.', 'href' => '/unit/laporan', 'read' => false, 'audience' => ['role' => 'user', 'orgId' => 'bag-hublang']],
            ['id' => 'n-2', 'ts' => '2026-03-08T08:00:00', 'title' => 'Tenggat pengajuan mendekat', 'body' => 'Batas pengajuan laporan periode 2026: 31 Maret 2026.', 'href' => '/unit/laporan', 'read' => false, 'audience' => ['role' => 'user']],
            ['id' => 'n-3', 'ts' => '2026-03-07T09:00:00', 'title' => 'RTP terlambat', 'body' => 'Terdapat rencana perlakuan yang melewati target waktu.', 'href' => '/unit/monitoring', 'read' => false, 'audience' => ['role' => 'user', 'orgId' => 'bag-distribusi']],
            ['id' => 'n-4', 'ts' => '2026-03-09T14:00:00', 'title' => 'Laporan diajukan', 'body' => 'Bagian Keuangan mengajukan laporan periode 2026.', 'href' => '/admin/pemeriksaan', 'read' => false, 'audience' => ['role' => 'superadmin']],
            ['id' => 'n-5', 'ts' => '2026-03-06T09:30:00', 'title' => 'Laporan diajukan ulang', 'body' => 'Bagian Perencana Teknik mengajukan ulang laporan.', 'href' => '/admin/pemeriksaan', 'read' => true, 'audience' => ['role' => 'superadmin']],
            ['id' => 'n-6', 'ts' => '2026-01-05T08:00:00', 'title' => 'Periode baru dibuka', 'body' => 'Periode Manajemen Risiko 2026 telah dibuka.', 'href' => '/unit/dashboard', 'read' => true, 'audience' => ['role' => 'user']],
        ];
        foreach ($notifications as $n) {
            AppNotification::updateOrCreate(['id' => $n['id']], $n);
        }

        $masterVersions = [
            ['id' => 'mv-1', 'key' => 'matrix', 'name' => 'Matriks Risiko 5×5', 'version' => 'v1.0', 'effective_date' => '2024-01-01', 'status' => 'Berlaku', 'description' => 'Sesuai Pedoman Manajemen Risiko', 'editor' => 'I Gede Putu Arsana'],
            ['id' => 'mv-2', 'key' => 'classification', 'name' => 'Klasifikasi Tingkat Risiko', 'version' => 'v1.0', 'effective_date' => '2024-01-01', 'status' => 'Berlaku', 'description' => 'Rentang 1–4, 5–11, 12–15, 16–19, 20–25', 'editor' => 'I Gede Putu Arsana'],
            ['id' => 'mv-3', 'key' => 'likelihood', 'name' => 'Kriteria Kemungkinan', 'version' => 'v1.0', 'effective_date' => '2024-01-01', 'status' => 'Berlaku', 'description' => 'Frekuensi & persentase', 'editor' => 'I Gede Putu Arsana'],
            ['id' => 'mv-4', 'key' => 'impact', 'name' => 'Kriteria Dampak per Kategori', 'version' => 'v1.0', 'effective_date' => '2026-03-05', 'status' => 'Berlaku', 'description' => 'Penyesuaian kriteria Risiko Operasional', 'editor' => 'Ni Luh Putu Ayu Lestari'],
            ['id' => 'mv-5', 'key' => 'impact', 'name' => 'Kriteria Dampak per Kategori', 'version' => 'v0.9', 'effective_date' => '2024-01-01', 'status' => 'Tidak Berlaku', 'description' => 'Versi awal', 'editor' => 'I Gede Putu Arsana'],
            ['id' => 'mv-6', 'key' => 'categories', 'name' => 'Kategori Risiko (13)', 'version' => 'v1.0', 'effective_date' => '2024-01-01', 'status' => 'Berlaku', 'description' => '13 kategori resmi', 'editor' => 'I Gede Putu Arsana'],
            ['id' => 'mv-7', 'key' => 'appetite', 'name' => 'Selera & Toleransi Risiko', 'version' => 'v1.0', 'effective_date' => '2024-01-01', 'status' => 'Berlaku', 'description' => 'Toleransi menunggu keputusan organisasi', 'editor' => 'I Gede Putu Arsana'],
            ['id' => 'mv-8', 'key' => 'treatment', 'name' => 'Strategi Perlakuan Risiko', 'version' => 'v1.0', 'effective_date' => '2024-01-01', 'status' => 'Berlaku', 'description' => '5 opsi perlakuan', 'editor' => 'I Gede Putu Arsana'],
            ['id' => 'mv-9', 'key' => 'assessment', 'name' => 'Konfigurasi Penilaian (FGD)', 'version' => 'v1.0', 'effective_date' => '2024-01-01', 'status' => 'Berlaku', 'description' => '6 responden, agregasi modus', 'editor' => 'I Gede Putu Arsana'],
        ];
        foreach ($masterVersions as $mv) {
            MasterVersion::updateOrCreate(['id' => $mv['id']], $mv);
        }

        RiskContext::updateOrCreate(
            ['org_id' => 'bag-distribusi', 'year' => 2026],
            [
                'org_id' => 'bag-distribusi',
                'year' => 2026,
                'owner' => 'Ni Made Sri Wahyuni',
                'owner_position' => 'Kepala Bidang Transmisi & Distribusi',
                'coordinator' => 'Gede Ariawan',
                'coordinator_position' => 'Sub Bidang Transmisi & Distribusi',
                'risk_appetite' => '10',
                'strategic_items' => [
                    ['id' => 'str-1', 'name' => 'Meningkatkan kontinuitas dan kualitas layanan air minum', 'unit' => 'Bidang Transmisi & Distribusi'],
                ],
                'business_process_items' => [
                    ['id' => 'bp-1', 'name' => 'Distribusi air bersih', 'unit' => 'Sub Bidang Transmisi & Distribusi'],
                    ['id' => 'bp-2', 'name' => 'Pengelolaan meter air pelanggan', 'unit' => 'Sub Bidang Meter Air'],
                    ['id' => 'bp-3', 'name' => 'Pengendalian kehilangan air (NRW)', 'unit' => 'Sub Bidang Pengendalian Kehilangan Air'],
                ],
                'stakeholder_items' => [
                    ['id' => 'sh-1', 'name' => 'Pelanggan', 'category' => 'Eksternal'],
                    ['id' => 'sh-2', 'name' => 'Direksi dan Bagian Terkait', 'category' => 'Internal'],
                    ['id' => 'sh-3', 'name' => 'Pemerintah Kabupaten Buleleng & Kontraktor', 'category' => 'Eksternal'],
                ],
                'scope' => 'Seluruh proses distribusi air bersih dari reservoir hingga sambungan pelanggan',
                'strategic_objective' => 'Meningkatkan kontinuitas dan kualitas layanan air minum',
                'program' => 'Program peremajaan pipa dan penurunan NRW',
                'business_process' => 'Distribusi air bersih; Pengelolaan meter air pelanggan; Pengendalian kehilangan air (NRW)',
                'kpi' => 'Kontinuitas 24 jam ≥ 90%; NRW < 25%',
                'internal_factors' => 'Usia pipa > 25 tahun di beberapa zona; keterbatasan teknisi',
                'external_factors' => 'Pembangunan jalan oleh pihak ketiga; musim kemarau',
                'stakeholders' => 'Pelanggan, Pemerintah Kabupaten, kontraktor',
                'regulations' => 'PP No. 122 Tahun 2015 tentang SPAM; Permendagri No. 37 Tahun 2018',
                'policies' => 'Pedoman Manajemen Risiko Perumda',
                'sop_refs' => 'SOP-DST-01 Perbaikan Kebocoran; SOP-DST-04 Pengaliran',
                'status' => 'draft',
                'updated_at_iso' => '2026-02-10T10:00:00',
            ]
        );

        SystemSetting::updateOrCreate(
            ['id' => 1],
            [
                'fgd_respondents' => 6,
                'treated_assessment_enabled' => false,
                'autosave_draft' => true,
                'max_upload_mb' => 10,
                'spi_approval_required' => false,
                'director_approval_required' => false,
            ]
        );
    }
}
