<?php

namespace Tests\Unit;

use App\Services\RiskEngine;
use InvalidArgumentException;
use PHPUnit\Framework\TestCase;

/**
 * White-box test: RiskEngine (getMatrixScore, classifyScore, appetiteRule)
 */
class RiskEngineWhiteBoxTest extends TestCase
{
    // WB-01: getMatrixScore - kombinasi valid (B1 false)
    public function test_wb01_matrix_score_valid(): void
    {
        $this->assertSame(19, RiskEngine::getMatrixScore(4, 4));
        $this->assertSame(20, RiskEngine::getMatrixScore(1, 5));
    }

    // WB-02: getMatrixScore - kombinasi di luar 1..5 (B1 true)
    public function test_wb02_matrix_score_invalid(): void
    {
        $this->expectException(InvalidArgumentException::class);
        RiskEngine::getMatrixScore(6, 1);
    }

    // WB-03 s.d. WB-07: classifyScore - kelima tingkat risiko (D1..D5 true / false berantai)
    public function test_wb03_to_wb07_classify_each_level(): void
    {
        $this->assertSame('Sangat Tinggi', RiskEngine::classifyScore(20));
        $this->assertSame('Tinggi', RiskEngine::classifyScore(16));
        $this->assertSame('Sedang', RiskEngine::classifyScore(15));
        $this->assertSame('Rendah', RiskEngine::classifyScore(5));
        $this->assertSame('Sangat Rendah', RiskEngine::classifyScore(4));
    }

    // WB-08: classifyScore - skor di luar rentang (D5 false)
    public function test_wb08_classify_out_of_range(): void
    {
        $this->expectException(InvalidArgumentException::class);
        RiskEngine::classifyScore(0);
    }

    // WB-09 s.d. WB-12: appetiteRule - setiap cabang match
    public function test_wb09_to_wb12_appetite_rule_branches(): void
    {
        $this->assertFalse(RiskEngine::appetiteRule('Rendah')['requiresTreatment']);
        $this->assertTrue(RiskEngine::appetiteRule('Sedang')['requiresTreatment']);
        $this->assertTrue(RiskEngine::appetiteRule('Sangat Tinggi')['requiresEscalation']);
        $this->expectException(InvalidArgumentException::class);
        RiskEngine::appetiteRule('Tidak Dikenal');
    }
}
