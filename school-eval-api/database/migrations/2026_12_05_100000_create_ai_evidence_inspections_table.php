<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * إنشاء جدول فحوصات الشواهد بالذكاء الاصطناعي (المرحلة الأولى - الشريحة 12)
     * وإضافة حقل المزود المنفّذ لجدول التحليل العام ai_analysis.
     */
    public function up(): void
    {
        Schema::create('ai_evidence_inspections', function (Blueprint $table) {
            $table->increments('inspection_id');
            $table->unsignedInteger('school_id');
            $table->unsignedInteger('document_version_id');
            $table->unsignedInteger('indicator_id')->nullable();
            $table->unsignedInteger('requested_by_user_id');
            $table->string('template_id', 30)->nullable();
            $table->string('ai_provider', 60)->default('deterministic-fallback');
            $table->text('extracted_summary')->nullable();
            $table->string('compliance_status', 30);
            $table->unsignedTinyInteger('compliance_score')->default(0);
            $table->json('matched_elements')->nullable();
            $table->json('missing_elements')->nullable();
            $table->json('raw_response_meta')->nullable();
            $table->dateTime('inspected_at');
            $table->timestamps();

            $table->foreign('school_id')->references('school_id')->on('schools');
            $table->foreign('document_version_id')->references('id')->on('document_versions');
            $table->foreign('indicator_id')->references('indicator_id')->on('indicators');
            $table->foreign('requested_by_user_id')->references('user_id')->on('users');

            $table->index(['document_version_id', 'indicator_id'], 'idx_ai_inspections_ver_ind');
            $table->index(['school_id', 'compliance_status'], 'idx_ai_inspections_school_status');
        });

        if (Schema::hasTable('ai_analysis') && !Schema::hasColumn('ai_analysis', 'ai_provider')) {
            Schema::table('ai_analysis', function (Blueprint $table) {
                $table->string('ai_provider', 60)->nullable()->after('input_scope');
            });
        }
    }

    /**
     * التراجع عن التهجير.
     */
    public function down(): void
    {
        if (Schema::hasTable('ai_analysis') && Schema::hasColumn('ai_analysis', 'ai_provider')) {
            Schema::table('ai_analysis', function (Blueprint $table) {
                $table->dropColumn('ai_provider');
            });
        }

        Schema::dropIfExists('ai_evidence_inspections');
    }
};
