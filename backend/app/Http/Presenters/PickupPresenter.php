<?php

namespace App\Http\Presenters;

use App\Models\PickupRequest;

/** Bentuk JSON permintaan antar-jemput sesuai kontrak API. */
class PickupPresenter
{
    public static function toArray(PickupRequest $r): array
    {
        return [
            'id' => $r->id,
            'code' => $r->code,
            'outlet' => ['id' => $r->outlet_id, 'name' => $r->outlet?->name],
            'customer_name' => $r->customer_name,
            'whatsapp' => $r->whatsapp,
            'address' => $r->address,
            'service' => ['id' => $r->service_id, 'name' => $r->service?->name, 'unit' => $r->service?->unit],
            'estimated_qty' => (float) $r->estimated_qty,
            'scheduled_date' => $r->scheduled_date?->format('Y-m-d'),
            'slot_start' => $r->slot_start,
            'slot_end' => $r->slot_end,
            'status' => $r->status,
            'estimated_subtotal' => (int) $r->estimated_subtotal,
            'estimated_delivery_fee' => (int) $r->estimated_delivery_fee,
            'estimated_total' => (int) $r->estimated_total,
            'note' => $r->note,
            'order_id' => $r->order_id,
            'created_at' => $r->created_at?->toIso8601String(),
        ];
    }
}
