<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * إضافة حقل preferred_theme إلى جدول users لحفظ تفضيل الثيم اللوني لكل مستخدم
 * (emerald | royal | amber-brown | null)
 */
return new class extends Migration
{
    /**
     * تشغيل التهجير وإضافة العمود.
     */
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('preferred_theme', 20)->nullable()->default(null)->after('status');
        });
    }

    /**
     * إلغاء التهجير وحذف العمود.
     */
    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('preferred_theme');
        });
    }
};
