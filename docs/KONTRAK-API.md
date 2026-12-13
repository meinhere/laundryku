# Kontrak API LaundryKu (backend ↔ frontend)

Semua endpoint berawalan `/api`, respons JSON. Error validasi: `422 {message, errors:{field:[pesan]}}` berbahasa Indonesia. Uang = integer rupiah. Waktu ISO 8601 UTC dari server; tampilan frontend zona Asia/Jakarta.

## Aturan domain inti

- Tahap order berurutan: `diterima → antri_cuci → dicuci → setrika_lipat → siap_diambil → selesai`. Label: Diterima, Antri Cuci, Dicuci, Setrika & Lipat, Siap Diambil, Selesai. Pembatalan: `status=dibatalkan` + alasan; tahap terakhir tetap tercatat.
- Kode nota: `LK-` + 8 karakter dari charset `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (tanpa 0/O/1/I), unik di DB. Kode jemput: `JM-` + 8 karakter charset sama.
- Harga server: `subtotal = round(qty × harga_snapshot)`. Ongkir: `delivery_type=antar` → gratis bila layanan kg dan qty ≥ `free_delivery_min_kg`, selain itu `delivery_fee`. `total = subtotal − discount + delivery_fee`. Estimasi selesai = `received_at + duration_days` hari kalender.
- Status bayar turunan: `belum_bayar` (paid=0), `dp` (0<paid<total), `lunas` (paid=total). Total pembayaran tidak boleh melebihi `total`.
- Poin: order kg selesai → `floor(qty) × points_per_kg` poin (pcs = 0), idempoten. Tukar: `redeem_points` poin → diskon `min(redeem_kg × harga layanan referensi tukar, subtotal)`; layanan referensi = service dengan `is_redeem_reference=true`. Tukar hanya sekali per order, order aktif, dan ditolak bila membuat `total < paid_amount`.
- Slot jemput: durasi 2 jam, mulai dari `open_time` outlet berurutan (07.00, 09.00, …), slot terakhir mulai ≤ `close_time − 2 jam`. Kapasitas efektif = `outlets.slot_capacity ?? settings.slot_capacity ?? 5`, dihitung dari permintaan berstatus `menunggu|dikonfirmasi|kurir_berangkat|selesai|terkonversi` pada outlet+tanggal+slot yang sama.
- Anti-spam jemput: maks 3 permintaan aktif (`menunggu|dikonfirmasi|kurir_berangkat`) per WA ternormalisasi.
- WA dinormalisasi ke `62…` (08… → 628…, +62… → 62…), validasi pola `^62[0-9]{9,13}$` setelah normalisasi.
- qty: kg 0,1–50 (2 desimal), pcs 1–100 (bilangan bulat).

## Publik

### GET /api/public/catalog
`{settings:{business_name, whatsapp, delivery_fee, free_delivery_min_kg, points_per_kg, redeem_points, redeem_kg, slot_capacity, example_tracking_code}, outlets:[{id,name,address,phone,open_time,close_time,is_open_now,slot_capacity}], services:[{id,name,unit,price,duration_days,is_redeem_reference}]}` — hanya outlet/layanan aktif. `is_open_now` dihitung server Asia/Jakarta.

### GET /api/public/track/{code}
Sukses `200 {found:true, order:{code, stage, stage_label, stages:[{key,label,at}], outlet_name, service_name, qty, unit, total, paid_amount, remaining, payment_status, delivery_type, received_at, estimated_at, masked_name, masked_wa, status}}`. `stages[].at` null untuk tahap belum tercapai. Tidak ditemukan: `404 {found:false, message:"Kode nota tidak ditemukan. Periksa kembali kode pada nota Anda."}`. Rate limit per IP.

### GET /api/public/pickup-slots?outlet_id=&date=
`{date, slots:[{start:"07:00", end:"09:00", remaining, available}]}`. Tanggal lampau → 422.

### POST /api/public/pickup-requests
Body: `{outlet_id, customer_name, whatsapp, address, service_id, estimated_qty, scheduled_date, slot_start, note?}`.
Sukses `201 {request:{code, outlet_name, service_name, estimated_qty, unit, scheduled_date, slot_start, slot_end, status:"menunggu"}, estimate:{subtotal, delivery_fee, total}, whatsapp_message, whatsapp_url}`. Kapasitas penuh / slot di luar jam / tanggal lampau → 422. Anti-spam ke-4 → 422.

### GET /api/public/points?wa=
`{found, masked_name, points, redeem_points, redeem_kg, can_redeem, history:[{delta, reason, order_code, at}]}` (maks 10 riwayat terakhir). Tidak ditemukan: `{found:false, points:0, ...}` tetap 200 agar tidak jadi oracle enumerasi kasar; rate limit per IP.

## Admin

Auth: cookie httpOnly `laundryku_token` (path `/api`, SameSite=Lax, 12 jam). Mutasi via cookie wajib header `X-Requested-With: XMLHttpRequest` (selain login). Tanpa header → 403. Token lama setelah logout → 401.

### POST /api/admin/login `{email, password}` → `{user:{id,name,email}}` + cookie. Salah → 401 generik. 5 gagal/menit per email+IP → 429.
### POST /api/admin/logout → `{message}`; mencabut semua token.
### GET /api/admin/me → `{user}`.

### GET /api/admin/dashboard?outlet_id=
`{date, totals:{orders_today, revenue_today, active_orders, ready_orders, pickup_pending}, by_stage:{diterima,antri_cuci,dicuci,setrika_lipat,siap_diambil,selesai}, outlets:[{id,name,orders_today,revenue_today,active_orders,ready_orders,pickup_pending}]}`. Omzet hari ini = pembayaran tercatat hari ini (Asia/Jakarta).

### Order (resource)
```
{id, code, outlet:{id,name}, customer:{id,name,whatsapp,points}, service_id,
 service:{name,unit,price}, qty, subtotal, discount, delivery_fee, total,
 paid_amount, remaining, payment_status, stage, stage_label, status,
 delivery_type, received_at, estimated_at, completed_at, cancelled_reason,
 points_awarded, points_redeemed, note,
 payments:[{id,amount,method,note,created_at}], events:[{stage,label,actor,note,at}], created_at}
```

- `GET /api/admin/orders?outlet_id=&stage=&status=&search=&page=&per_page=` → `{data:[order], meta:{current_page,last_page,total,per_page}}` (per_page maks 50, urut terbaru).
- `POST /api/admin/orders` `{outlet_id, customer_name, whatsapp, service_id, qty, delivery_type, note?}` → 201 order. Pelanggan dibuat/ditemukan via WA ternormalisasi.
- `GET /api/admin/orders/{id}` → `{order}`.
- `POST /api/admin/orders/{id}/advance` `{expected_stage}` → 200 order. Bila tahap server ≠ expected_stage → `409 {message:"Tahap order sudah berubah. Muat ulang data lalu coba lagi."}`. Order selesai/dibatalkan → 422. Mencapai `selesai` → poin ditambah atomik.
- `POST /api/admin/orders/{id}/cancel` `{reason}` → 200 order. Order selesai → 422.
- `POST /api/admin/orders/{id}/payments` `{amount, method:"tunai|transfer|qris", note?}` → 201 `{payment, order}`. Melebihi sisa tagihan → 422.
- `POST /api/admin/orders/{id}/redeem-points` → 200 order. Poin kurang / sudah ditukar / order tidak aktif → 422.

### Antar-jemput
Resource: `{id, code, outlet:{id,name}, customer_name, whatsapp, address, service:{id,name,unit}, estimated_qty, scheduled_date, slot_start, slot_end, status, estimated_subtotal, estimated_delivery_fee, estimated_total, note, order_id, created_at}`.
- `GET /api/admin/pickup-requests?outlet_id=&status=&date=&page=` → paginasi sama.
- `POST /api/admin/pickup-requests/{id}/status` `{status:"dikonfirmasi|kurir_berangkat|selesai|dibatalkan"}` — transisi maju berurutan dari `menunggu`; `dibatalkan` boleh dari status aktif mana pun; status akhir (`terkonversi|dibatalkan|kedaluwarsa`) → 422.
- `POST /api/admin/pickup-requests/{id}/convert` `{qty?, service_id?}` → 201 `{order, request}`. Hanya dari `dikonfirmasi|kurir_berangkat|selesai`. Order dibuat `delivery_type=antar`, harga dihitung ulang server dari qty final; request menjadi `terkonversi`.

### Layanan & outlet
- `GET /api/admin/services` → `{data:[{id,name,unit,price,duration_days,is_active,is_redeem_reference}]}` (semua, termasuk nonaktif).
- `POST /api/admin/services` / `PUT /api/admin/services/{id}` `{name, unit, price, duration_days, is_active, is_redeem_reference}`. Menyetel `is_redeem_reference=true` mematikan flag layanan lain.
- `DELETE /api/admin/services/{id}` → menonaktifkan (`is_active=false`), bukan hapus fisik.
- `GET/POST/PUT/DELETE /api/admin/outlets` pola sama: `{name, address, phone, open_time:"07:00", close_time:"20:00", slot_capacity (nullable), is_active}`. DELETE = nonaktifkan.

### Pelanggan & poin
- `GET /api/admin/customers?search=&page=` → `{data:[{id,name,whatsapp,points,orders_count}], meta}`.
- `GET /api/admin/customers/{id}` → `{customer:{..., ledger:[{id,delta,reason,balance_after,order_code,at}]}}`.
- `POST /api/admin/customers/{id}/points` `{delta, reason}` → 200 customer. delta ≠ 0; hasil saldo < 0 → 422.

### Laporan & pengaturan
- `GET /api/admin/reports?days=7` → `{days:[{date, orders, kg, revenue, outlets:[{outlet_id,name,orders,kg,revenue}]}], totals:{orders,kg,revenue}}`. kg = jumlah qty order kg yang diterima pada tanggal itu; revenue = pembayaran pada tanggal itu.
- `GET /api/admin/settings` → `{settings:{business_name, whatsapp, delivery_fee, free_delivery_min_kg, points_per_kg, redeem_points, redeem_kg, slot_capacity, example_tracking_code}}`.
- `PUT /api/admin/settings` — field sama, semua opsional kecuali yang dikirim divalidasi; `whatsapp` dinormalisasi.

## Internal

### POST /api/internal/sweep-expired
Header `X-Scheduler-Secret: <SCHEDULER_SECRET>`. Mengedaluwarsakan permintaan `menunggu` berumur > 48 jam → `{expired:n}`. Secret salah → 403.

## Skema DB

`users, outlets(name,address,phone,open_time,close_time,slot_capacity?,is_active), services(name,unit,price,duration_days,is_active,is_redeem_reference), customers(name,whatsapp unique,points), orders(code unique,outlet_id,customer_id,service_id?,service_name,service_unit,service_price,qty,subtotal,discount,delivery_fee,total,delivery_type,stage,status,points_awarded,points_redeemed,received_at,estimated_at,completed_at?,cancelled_reason?,note?,pickup_request_id?), order_events(order_id,stage,actor,note?), payments(order_id,amount,method,note?,created_by), pickup_requests(code unique,outlet_id,customer_name,whatsapp,address,service_id,estimated_qty,scheduled_date,slot_start,slot_end,status,estimated_subtotal,estimated_delivery_fee,estimated_total,note?,order_id?,expires_at), point_ledger(customer_id,order_id?,delta,reason,balance_after), settings(key,value), audit_logs(user_id?,actor,action,entity_type,entity_id,before?,after?,ip?)` + tabel Sanctum & cache/session/jobs bawaan.

Indeks: orders.code unik; orders(outlet_id,stage), orders(received_at), orders(customer_id); pickup_requests(outlet_id,scheduled_date,slot_start), pickup_requests(whatsapp,status); payments(order_id,created_at); point_ledger(customer_id,created_at).
