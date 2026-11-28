<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class UserThemePreferenceTest extends TestCase
{
    use DatabaseTransactions;

    private function createTestUser(): User
    {
        return User::create([
            'username'      => 'theme_user_' . substr(uniqid(), -8),
            'password_hash' => Hash::make('Password@2026'),
            'full_name'     => 'مستخدم اختبار الثيمات',
            'email'         => 'theme_' . substr(uniqid(), -8) . '@example.com',
            'user_type'     => 'system',
            'status'        => 'Active',
        ]);
    }

    public function test_unauthenticated_user_cannot_update_theme(): void
    {
        $response = $this->patchJson('/api/v1/auth/theme', [
            'preferredTheme' => 'royal',
        ]);

        $response->assertStatus(401);
    }

    public function test_authenticated_user_can_save_valid_themes_and_null_and_fetch_in_me(): void
    {
        $user = $this->createTestUser();
        Sanctum::actingAs($user);

        // القيمة الافتراضية قبل التخصيص تكون null
        $meInitial = $this->getJson('/api/v1/auth/me');
        $meInitial->assertStatus(200)
            ->assertJsonPath('data.preferredTheme', null);

        foreach (['emerald', 'royal', 'amber-brown'] as $themeId) {
            $patchResponse = $this->patchJson('/api/v1/auth/theme', [
                'preferredTheme' => $themeId,
            ]);

            $patchResponse->assertStatus(200)
                ->assertJsonPath('data.preferredTheme', $themeId);

            $this->assertDatabaseHas('users', [
                'user_id'         => $user->user_id,
                'preferred_theme' => $themeId,
            ]);

            $meResponse = $this->getJson('/api/v1/auth/me');
            $meResponse->assertStatus(200)
                ->assertJsonPath('data.preferredTheme', $themeId);
        }

        // إعادة التعيين إلى null (الافتراضي الذكي حسب الدور)
        $resetResponse = $this->patchJson('/api/v1/auth/theme', [
            'preferredTheme' => null,
        ]);

        $resetResponse->assertStatus(200)
            ->assertJsonPath('data.preferredTheme', null);

        $this->assertDatabaseHas('users', [
            'user_id'         => $user->user_id,
            'preferred_theme' => null,
        ]);
    }

    public function test_invalid_theme_is_rejected_with_422(): void
    {
        $user = $this->createTestUser();
        Sanctum::actingAs($user);

        $response = $this->patchJson('/api/v1/auth/theme', [
            'preferredTheme' => 'neon-purple',
        ]);

        $response->assertStatus(422)
            ->assertJsonValidationErrors(['preferredTheme']);
    }

    public function test_update_profile_supports_optional_preferred_theme(): void
    {
        $user = $this->createTestUser();
        Sanctum::actingAs($user);

        $response = $this->putJson('/api/v1/auth/profile', [
            'fullName'       => 'اسم محدث مع ثيم',
            'preferredTheme' => 'amber-brown',
        ]);

        $response->assertStatus(200)
            ->assertJsonPath('data.fullName', 'اسم محدث مع ثيم')
            ->assertJsonPath('data.preferredTheme', 'amber-brown');
    }
}
