<?php

use Illuminate\Support\Facades\Schedule;

// Kedaluwarsakan permintaan jemput menunggu > 48 jam setiap jam
// (butuh `php artisan schedule:run` via cron di produksi; endpoint
// /api/internal/sweep-expired adalah jalur scheduler eksternal).
Schedule::command('laundryku:sweep-expired')->hourly();
