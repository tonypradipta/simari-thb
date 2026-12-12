<?php

namespace App\Services;

use InvalidArgumentException;

class RiskEngine
{
    public const POLICY_VERSION = 'PMR-2024 v1.0';

    /**
     * Official 5x5 matrix from the Risk Management Guideline. Keyed [likelihood][impact].
     */
    public const RISK_MATRIX = [
        5 => [1 => 9, 2 => 15, 3 => 18, 4 => 23, 5 => 25],
        4 => [1 => 6, 2 => 12, 3 => 16, 4 => 19, 5 => 24],
        3 => [1 => 4, 2 => 10, 3 => 14, 4 => 17, 5 => 22],
        2 => [1 => 2, 2 => 7, 3 => 11, 4 => 13, 5 => 21],
        1 => [1 => 1, 2 => 3, 3 => 5, 4 => 8, 5 => 20],
    ];

    public const RISK_CATEGORIES = [
        'Risiko Strategis',
        'Risiko Kebijakan',
        'Risiko Kepatuhan',
        'Risiko Legal/Hukum',
        'Risiko Fraud/Korupsi',
        'Risiko Reputasi',
        'Risiko Operasional',
        'Risiko Keuangan',
        'Risiko SDM',
        'Risiko Keselamatan Kerja (K3)',
        'Risiko Aset',
        'Risiko Kinerja',
        'Risiko HSSE',
    ];

    public const TREATMENT_STRATEGIES = [
        'Mengurangi Kemungkinan',
        'Mengurangi Dampak',
        'Mengalihkan / Berbagi Risiko',
        'Menghindari Risiko',
        'Menerima Risiko',
    ];

    public const LOCKED_FOR_USER = [
        'Diajukan',
        'Dalam Pemeriksaan',
        'Diajukan Ulang',
        'Disetujui',
        'Dikunci',
        'Dikonsolidasikan',
    ];

    /** Status yang juga mengunci Monitoring & Keterjadian Risiko (setelah disetujui, keduanya tetap terbuka). */
    public const LOCKED_FOR_MONITORING = [
        'Diajukan',
        'Dalam Pemeriksaan',
        'Diajukan Ulang',
        'Dikunci',
    ];

    public static function getMatrixScore(int $likelihood, int $impact): int
    {
        if (!isset(self::RISK_MATRIX[$likelihood][$impact])) {
            throw new InvalidArgumentException("Kombinasi tidak valid: K{$likelihood} x D{$impact}");
        }

        return self::RISK_MATRIX[$likelihood][$impact];
    }

    public static function classifyScore(int $score): string
    {
        if ($score >= 20 && $score <= 25) {
            return 'Sangat Tinggi';
        }
        if ($score >= 16 && $score <= 19) {
            return 'Tinggi';
        }
        if ($score >= 12 && $score <= 15) {
            return 'Sedang';
        }
        if ($score >= 5 && $score <= 11) {
            return 'Rendah';
        }
        if ($score >= 1 && $score <= 4) {
            return 'Sangat Rendah';
        }

        throw new InvalidArgumentException("Skor di luar rentang: {$score}");
    }

    public static function assess(int $likelihood, int $impact): array
    {
        $score = self::getMatrixScore($likelihood, $impact);

        return [
            'score' => $score,
            'level' => self::classifyScore($score),
        ];
    }

    public static function isFraud(string $category, bool $fraudIndicator): bool
    {
        return $category === 'Risiko Fraud/Korupsi' || $fraudIndicator;
    }

    public static function appetiteRule(string $level): array
    {
        return match ($level) {
            'Sangat Rendah', 'Rendah' => [
                'appetite' => 'Dapat diterima tanpa mitigasi khusus, tetap dipantau',
                'requiresTreatment' => false,
                'requiresEscalation' => false,
            ],
            'Sedang', 'Tinggi' => [
                'appetite' => 'Memerlukan perlakuan risiko',
                'requiresTreatment' => true,
                'requiresEscalation' => false,
            ],
            'Sangat Tinggi' => [
                'appetite' => 'Memerlukan perlakuan risiko dan eskalasi yang sesuai',
                'requiresTreatment' => true,
                'requiresEscalation' => true,
            ],
            default => throw new InvalidArgumentException("Tingkat risiko tidak valid: {$level}"),
        };
    }
}
