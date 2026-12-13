<?php

namespace App\Http\Presenters;

use App\Models\Order;

/** Bentuk JSON order sesuai kontrak API. */
class OrderPresenter
{
    public static function toArray(Order $o): array
    {
        $paid = $o->paidAmount();

        return [
            'id' => $o->id,
            'code' => $o->code,
            'outlet' => ['id' => $o->outlet_id, 'name' => $o->outlet?->name],
            'customer' => [
                'id' => $o->customer_id,
                'name' => $o->customer?->name,
                'whatsapp' => $o->customer?->whatsapp,
                'points' => (int) ($o->customer?->points ?? 0),
            ],
            'service_id' => $o->service_id,
            'service' => ['name' => $o->service_name, 'unit' => $o->service_unit, 'price' => (int) $o->service_price],
            'qty' => (float) $o->qty,
            'subtotal' => (int) $o->subtotal,
            'discount' => (int) $o->discount,
            'delivery_fee' => (int) $o->delivery_fee,
            'total' => (int) $o->total,
            'paid_amount' => $paid,
            'remaining' => max(0, (int) $o->total - $paid),
            'payment_status' => $o->paymentStatus($paid),
            'stage' => $o->stage,
            'stage_label' => Order::STAGE_LABELS[$o->stage] ?? $o->stage,
            'status' => $o->status,
            'delivery_type' => $o->delivery_type,
            'received_at' => $o->received_at?->toIso8601String(),
            'estimated_at' => $o->estimated_at?->toIso8601String(),
            'completed_at' => $o->completed_at?->toIso8601String(),
            'cancelled_reason' => $o->cancelled_reason,
            'points_awarded' => (int) $o->points_awarded,
            'points_redeemed' => (int) $o->points_redeemed,
            'note' => $o->note,
            'payments' => $o->relationLoaded('payments')
                ? $o->payments->map(fn ($p) => [
                    'id' => $p->id, 'amount' => (int) $p->amount, 'method' => $p->method,
                    'note' => $p->note, 'created_at' => $p->created_at?->toIso8601String(),
                ])->values()->all()
                : [],
            'events' => $o->relationLoaded('events')
                ? $o->events->map(fn ($e) => [
                    'stage' => $e->stage,
                    'label' => Order::STAGE_LABELS[$e->stage] ?? $e->stage,
                    'actor' => $e->actor, 'note' => $e->note,
                    'at' => $e->created_at?->toIso8601String(),
                ])->values()->all()
                : [],
            'created_at' => $o->created_at?->toIso8601String(),
        ];
    }
}
