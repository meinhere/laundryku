<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Tabel inti LaundryKu. Portabel SQLite/PostgreSQL/MySQL:
 * tanpa SQL khusus driver, uang integer rupiah, qty desimal 2 angka.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('outlets', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('address')->nullable();
            $table->string('phone')->nullable();
            $table->string('open_time', 5)->default('07:00');
            $table->string('close_time', 5)->default('20:00');
            $table->unsignedInteger('slot_capacity')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('services', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('unit', 10); // kg | pcs
            $table->unsignedBigInteger('price');
            $table->unsignedInteger('duration_days')->default(2);
            $table->boolean('is_active')->default(true);
            $table->boolean('is_redeem_reference')->default(false);
            $table->timestamps();
        });

        Schema::create('customers', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('whatsapp')->unique();
            $table->integer('points')->default(0);
            $table->timestamps();
        });

        // pickup_requests dibuat sebelum orders karena orders.pickup_request_id
        // merujuk ke sini; FK pickup_requests.order_id ditambahkan setelah
        // tabel orders ada (relasi melingkar).
        Schema::create('pickup_requests', function (Blueprint $table) {
            $table->id();
            $table->string('code')->unique();
            $table->foreignId('outlet_id')->constrained()->cascadeOnDelete();
            $table->string('customer_name');
            $table->string('whatsapp');
            $table->text('address');
            $table->foreignId('service_id')->constrained()->restrictOnDelete();
            $table->decimal('estimated_qty', 8, 2);
            $table->date('scheduled_date');
            $table->string('slot_start', 5);
            $table->string('slot_end', 5);
            $table->string('status')->default('menunggu');
            $table->unsignedBigInteger('estimated_subtotal')->default(0);
            $table->unsignedBigInteger('estimated_delivery_fee')->default(0);
            $table->unsignedBigInteger('estimated_total')->default(0);
            $table->text('note')->nullable();
            $table->unsignedBigInteger('order_id')->nullable();
            $table->timestamp('expires_at');
            $table->timestamps();
            $table->index(['outlet_id', 'scheduled_date', 'slot_start']);
            $table->index(['whatsapp', 'status']);
        });

        Schema::create('orders', function (Blueprint $table) {
            $table->id();
            $table->string('code')->unique();
            $table->foreignId('outlet_id')->constrained()->restrictOnDelete();
            $table->foreignId('customer_id')->constrained()->restrictOnDelete();
            $table->foreignId('service_id')->nullable()->constrained()->nullOnDelete();
            // Snapshot layanan saat order dibuat: perubahan tarif tidak
            // mengubah order lama.
            $table->string('service_name');
            $table->string('service_unit', 10);
            $table->unsignedBigInteger('service_price');
            $table->decimal('qty', 8, 2);
            $table->unsignedBigInteger('subtotal');
            $table->unsignedBigInteger('discount')->default(0);
            $table->unsignedBigInteger('delivery_fee')->default(0);
            $table->unsignedBigInteger('total');
            $table->string('delivery_type')->default('ambil_sendiri'); // antar | ambil_sendiri
            $table->string('stage')->default('diterima');
            $table->string('status')->default('aktif'); // aktif | dibatalkan
            $table->integer('points_awarded')->default(0);
            $table->integer('points_redeemed')->default(0);
            $table->timestamp('received_at');
            $table->timestamp('estimated_at');
            $table->timestamp('completed_at')->nullable();
            $table->string('cancelled_reason')->nullable();
            $table->text('note')->nullable();
            $table->foreignId('pickup_request_id')->nullable()->constrained('pickup_requests')->nullOnDelete();
            $table->timestamps();
            $table->index(['outlet_id', 'stage']);
            $table->index('received_at');
            $table->index('customer_id');
        });

        Schema::table('pickup_requests', function (Blueprint $table) {
            $table->foreign('order_id')->references('id')->on('orders')->nullOnDelete();
        });

        Schema::create('order_events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('order_id')->constrained()->cascadeOnDelete();
            $table->string('stage');
            $table->string('actor')->nullable();
            $table->string('note')->nullable();
            $table->timestamps();
            $table->index(['order_id', 'created_at']);
        });

        Schema::create('payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('order_id')->constrained()->cascadeOnDelete();
            $table->unsignedBigInteger('amount');
            $table->string('method'); // tunai | transfer | qris
            $table->string('note')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->index(['order_id', 'created_at']);
        });

        Schema::create('point_ledger', function (Blueprint $table) {
            $table->id();
            $table->foreignId('customer_id')->constrained()->cascadeOnDelete();
            $table->foreignId('order_id')->nullable()->constrained()->nullOnDelete();
            $table->integer('delta');
            $table->string('reason');
            $table->integer('balance_after');
            $table->timestamps();
            $table->index(['customer_id', 'created_at']);
        });

        Schema::create('settings', function (Blueprint $table) {
            $table->id();
            $table->string('key')->unique();
            $table->text('value')->nullable();
            $table->timestamps();
        });

        Schema::create('audit_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('actor')->nullable();
            $table->string('action');
            $table->string('entity_type');
            $table->unsignedBigInteger('entity_id')->nullable();
            $table->json('before')->nullable();
            $table->json('after')->nullable();
            $table->string('ip')->nullable();
            $table->timestamp('created_at')->nullable();
            $table->index(['entity_type', 'entity_id']);
        });
    }

    public function down(): void
    {
        Schema::table('pickup_requests', function (Blueprint $table) {
            $table->dropForeign(['order_id']);
        });
        Schema::dropIfExists('audit_logs');
        Schema::dropIfExists('settings');
        Schema::dropIfExists('point_ledger');
        Schema::dropIfExists('payments');
        Schema::dropIfExists('order_events');
        Schema::dropIfExists('orders');
        Schema::dropIfExists('pickup_requests');
        Schema::dropIfExists('customers');
        Schema::dropIfExists('services');
        Schema::dropIfExists('outlets');
    }
};
