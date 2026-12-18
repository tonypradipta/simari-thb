<?php

namespace Tests\Unit;

use App\Services\RiskEngine;
use InvalidArgumentException;
use PHPUnit\Framework\TestCase;

/** Nilai harapan disalin dari matriks pedoman (Gambar 3.63), bukan dari kode yang diuji. */
class RiskMatrixTest extends TestCase
{
    /** Baris: K 1–5. Kolom: D 1–5. */
    private const EXPECTED = [
        [1, 3, 5, 8, 20],
        [2, 7, 11, 13, 21],
        [4, 10, 14, 17, 22],
        [6, 12, 16, 19, 24],
        [9, 15, 18, 23, 25],
    ];

    private const RANGES = ['Sangat Rendah' => [1, 4], 'Rendah' => [5, 11], 'Sedang' => [12, 15], 'Tinggi' => [16, 19], 'Sangat Tinggi' => [20, 25]];

    public function test_all_25_cells(): void
    {
        foreach (self::EXPECTED as $k => $row) {
            foreach ($row as $d => $score) {
                $this->assertSame($score, RiskEngine::getMatrixScore($k + 1, $d + 1), 'K' . ($k + 1) . ' D' . ($d + 1));
            }
        }
    }

    public function test_every_score_falls_in_its_range(): void
    {
        foreach (self::RANGES as $level => [$min, $max]) {
            foreach (range($min, $max) as $score) {
                $this->assertSame($level, RiskEngine::classifyScore($score));
            }
        }
    }

    public static function outOfRange(): array
    {
        return ['K 0' => [0, 1], 'K 6' => [6, 1], 'D 0' => [1, 0], 'D 6' => [1, 6]];
    }

    /** @dataProvider outOfRange */
    public function test_matrix_rejects_values_out_of_range(int $k, int $d): void
    {
        $this->expectException(InvalidArgumentException::class);
        RiskEngine::getMatrixScore($k, $d);
    }

    public static function scoresOutOfRange(): array
    {
        return ['0' => [0], '26' => [26]];
    }

    /** @dataProvider scoresOutOfRange */
    public function test_scores_out_of_range_are_rejected(int $score): void
    {
        $this->expectException(InvalidArgumentException::class);
        RiskEngine::classifyScore($score);
    }

    public function test_modes(): void
    {
        $this->assertSame([3], RiskEngine::modes([3, 3, 5]));
        $this->assertSame([2, 4], RiskEngine::modes([4, 2, 4, 2, 1]));
        $this->assertSame([], RiskEngine::modes([]));
    }
}
