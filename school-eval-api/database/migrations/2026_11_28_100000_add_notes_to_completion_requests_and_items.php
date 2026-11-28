<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('completion_requests', function (Blueprint $table) {
            if (!Schema::hasColumn('completion_requests', 'notes')) {
                $table->text('notes')->nullable()->after('completion_deadline');
            }
        });

        Schema::table('completion_request_items', function (Blueprint $table) {
            if (!Schema::hasColumn('completion_request_items', 'resolution_notes')) {
                $table->text('resolution_notes')->nullable()->after('allowed_actions');
            }
        });
    }

    public function down(): void
    {
        Schema::table('completion_requests', function (Blueprint $table) {
            if (Schema::hasColumn('completion_requests', 'notes')) {
                $table->dropColumn('notes');
            }
        });

        Schema::table('completion_request_items', function (Blueprint $table) {
            if (Schema::hasColumn('completion_request_items', 'resolution_notes')) {
                $table->dropColumn('resolution_notes');
            }
        });
    }
};
