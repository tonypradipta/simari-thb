<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use RuntimeException;

abstract class TestCase extends BaseTestCase
{
    use CreatesApplication;

    /** Tes mengubah isi basis data, jadi hanya boleh berjalan pada basis data pengujian. */
    protected function setUp(): void
    {
        parent::setUp();
        $database = (string) config('database.connections.' . config('database.default') . '.database');
        if (!str_ends_with($database, '_test')) {
            throw new RuntimeException("Tes dihentikan: basis data \"{$database}\" bukan basis data pengujian (*_test).");
        }
    }
}
