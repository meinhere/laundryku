<?php

/*
|--------------------------------------------------------------------------
| Pesan Validasi Bahasa Indonesia
|--------------------------------------------------------------------------
|
| Pesan kesalahan validasi yang ditampilkan ke pengguna. Hanya aturan yang
| dipakai aplikasi yang diterjemahkan; sisanya mengikuti format yang sama.
|
*/

return [

    'accepted' => ':attribute harus diterima.',
    'array' => ':attribute harus berupa daftar.',
    'between' => [
        'array' => ':attribute harus berisi antara :min dan :max item.',
        'file' => ':attribute harus berukuran antara :min dan :max kilobyte.',
        'numeric' => ':attribute harus antara :min dan :max.',
        'string' => ':attribute harus antara :min dan :max karakter.',
    ],
    'boolean' => ':attribute harus berupa benar atau salah.',
    'date' => ':attribute harus berupa tanggal yang valid.',
    'date_format' => ':attribute harus sesuai format :format.',
    'email' => ':attribute harus berupa alamat email yang valid.',
    'exists' => ':attribute yang dipilih tidak valid.',
    'gt' => [
        'array' => ':attribute harus berisi lebih dari :value item.',
        'file' => ':attribute harus berukuran lebih dari :value kilobyte.',
        'numeric' => ':attribute harus lebih besar dari :value.',
        'string' => ':attribute harus lebih dari :value karakter.',
    ],
    'gte' => [
        'array' => ':attribute harus berisi :value item atau lebih.',
        'file' => ':attribute harus berukuran :value kilobyte atau lebih.',
        'numeric' => ':attribute harus :value atau lebih.',
        'string' => ':attribute harus :value karakter atau lebih.',
    ],
    'in' => ':attribute yang dipilih tidak valid.',
    'integer' => ':attribute harus berupa angka bulat.',
    'lt' => [
        'array' => ':attribute harus berisi kurang dari :value item.',
        'file' => ':attribute harus berukuran kurang dari :value kilobyte.',
        'numeric' => ':attribute harus kurang dari :value.',
        'string' => ':attribute harus kurang dari :value karakter.',
    ],
    'lte' => [
        'array' => ':attribute harus berisi :value item atau kurang.',
        'file' => ':attribute harus berukuran :value kilobyte atau kurang.',
        'numeric' => ':attribute harus :value atau kurang.',
        'string' => ':attribute harus :value karakter atau kurang.',
    ],
    'max' => [
        'array' => ':attribute tidak boleh berisi lebih dari :max item.',
        'file' => ':attribute tidak boleh berukuran lebih dari :max kilobyte.',
        'numeric' => ':attribute tidak boleh lebih besar dari :max.',
        'string' => ':attribute tidak boleh lebih dari :max karakter.',
    ],
    'min' => [
        'array' => ':attribute harus berisi minimal :min item.',
        'file' => ':attribute harus berukuran minimal :min kilobyte.',
        'numeric' => ':attribute harus minimal :min.',
        'string' => ':attribute harus minimal :min karakter.',
    ],
    'not_in' => ':attribute yang dipilih tidak valid.',
    'numeric' => ':attribute harus berupa angka.',
    'required' => ':attribute wajib diisi.',
    '(and :count more error)' => '(dan :count kesalahan lagi)',
    '(and :count more errors)' => '(dan :count kesalahan lagi)',
    'string' => ':attribute harus berupa teks.',
    'unique' => ':attribute sudah digunakan.',

    /*
    |--------------------------------------------------------------------------
    | Nama Atribut Kustom
    |--------------------------------------------------------------------------
    */

    'attributes' => [
        'address' => 'Alamat',
        'amount' => 'Jumlah pembayaran',
        'business_name' => 'Nama usaha',
        'close_time' => 'Jam tutup',
        'customer_name' => 'Nama pelanggan',
        'date' => 'Tanggal',
        'delivery_fee' => 'Ongkos antar',
        'delta' => 'Penyesuaian poin',
        'duration_days' => 'Durasi pengerjaan',
        'email' => 'Email',
        'estimated_qty' => 'Perkiraan jumlah',
        'example_tracking_code' => 'Kode nota contoh',
        'expected_stage' => 'Tahap saat ini',
        'free_delivery_min_kg' => 'Minimal gratis ongkir',
        'is_active' => 'Status aktif',
        'is_redeem_reference' => 'Referensi tukar poin',
        'method' => 'Metode pembayaran',
        'name' => 'Nama',
        'note' => 'Catatan',
        'open_time' => 'Jam buka',
        'outlet_id' => 'Outlet',
        'password' => 'Kata sandi',
        'phone' => 'Nomor telepon',
        'points' => 'Poin',
        'points_per_kg' => 'Poin per kg',
        'price' => 'Harga',
        'qty' => 'Jumlah',
        'reason' => 'Alasan',
        'redeem_kg' => 'Kg hasil tukar',
        'redeem_points' => 'Poin untuk tukar',
        'scheduled_date' => 'Tanggal jemput',
        'service_id' => 'Layanan',
        'slot_capacity' => 'Kapasitas slot',
        'slot_start' => 'Jam jemput',
        'stage' => 'Tahap',
        'status' => 'Status',
        'unit' => 'Satuan',
        'whatsapp' => 'Nomor WhatsApp',
    ],

];
