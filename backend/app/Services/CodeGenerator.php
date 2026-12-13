<?php

namespace App\Services;

use Illuminate\Database\Eloquent\Model;

/**
 * Kode nota LK-XXXXXXXX dan kode jemput JM-XXXXXXXX dari charset tanpa
 * karakter membingungkan (0/O/1/I). Keunikan dijamin constraint DB;
 * tabrakan sangat jarang diulang dengan kode baru.
 */
class CodeGenerator
{
    public const CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

    public static function make(string $prefix): string
    {
        $code = $prefix.'-';
        $max = strlen(self::CHARSET) - 1;
        for ($i = 0; $i < 8; $i++) {
            $code .= self::CHARSET[random_int(0, $max)];
        }

        return $code;
    }

    /** @param class-string<Model> $modelClass */
    public static function unique(string $prefix, string $modelClass): string
    {
        for ($attempt = 0; $attempt < 10; $attempt++) {
            $code = self::make($prefix);
            if (! $modelClass::query()->where('code', $code)->exists()) {
                return $code;
            }
        }

        return self::make($prefix);
    }
}
