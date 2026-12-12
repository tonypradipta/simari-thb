<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Isi kriteria penilaian yang dapat diubah admin: `likelihood` dan `impact`. */
class MasterCriteria extends Model
{
    protected $table = 'master_criteria';
    protected $primaryKey = 'key';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = ['key', 'value'];

    protected $casts = ['value' => 'array'];

    public static function toFrontend(): object
    {
        return (object) self::all()->pluck('value', 'key')->all();
    }
}
