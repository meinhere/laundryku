<?php

namespace App\Exceptions;

use RuntimeException;

/**
 * Dilempar bila tahap order di server tidak sama dengan expected_stage
 * yang dikirim klien (data basi / sudah diubah admin lain).
 * Diterjemahkan menjadi HTTP 409.
 */
class StageConflictException extends RuntimeException
{
    public function __construct()
    {
        parent::__construct('Tahap order sudah berubah. Muat ulang data lalu coba lagi.');
    }
}
