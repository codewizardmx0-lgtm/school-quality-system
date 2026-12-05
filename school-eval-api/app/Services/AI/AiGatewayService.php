<?php

namespace App\Services\AI;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * بوابة الاتصال الموحدة بمزودي الذكاء الاصطناعي الاستشاري (AiGatewayService).
 *
 * تدعم:
 * - Gemini 2.5 Flash (الافتراضي: نصوص + PDF + صور مباشرة عبر REST generateContent)
 * - OpenAI-Compatible API (مثل DeepSeek / OpenRouter / OpenCode للنصوص والخطط)
 * مع التحويل التلقائي الآمن (null => Deterministic Fallback) عند غياب المفتاح أو خطأ الشبكة أو 429.
 */
class AiGatewayService
{
    /**
     * حالة التهيئة الحالية لعرضها في الواجهة (دون كشف أي مفاتيح سرية).
     *
     * @return array<string, mixed>
     */
    public function getStatusSummary(): array
    {
        $driver = (string) config('services.ai.provider', 'gemini');
        $geminiKey = (string) config('services.ai.gemini.api_key', '');
        $compatKey = (string) config('services.ai.openai_compatible.api_key', '');

        $hasLiveKey = match ($driver) {
            'openai_compatible' => trim($compatKey) !== '',
            'fallback'          => false,
            default             => trim($geminiKey) !== '',
        };

        $modelName = match ($driver) {
            'openai_compatible' => (string) config('services.ai.openai_compatible.model', 'deepseek/deepseek-chat'),
            'fallback'          => 'deterministic-fallback',
            default             => (string) config('services.ai.gemini.model', 'gemini-2.5-flash'),
        };

        return [
            'configuredDriver' => $driver,
            'activeModel'      => $hasLiveKey ? $modelName : 'deterministic-fallback',
            'hasLiveKey'       => $hasLiveKey,
            'supportsBinary'   => $driver === 'gemini' && trim($geminiKey) !== '',
        ];
    }

    /**
     * طلب مخرج JSON مهيكل من المزود النشط، أو إرجاع null لتفعيل الفولباك الحتمي.
     *
     * @param  string $prompt
     * @param  array{mimeType: string, data: string}|null $inlineAttachment
     * @return array{provider: string, data: array<string, mixed>, meta: array<string, mixed>}|null
     */
    public function generateStructuredJson(string $prompt, ?array $inlineAttachment = null): ?array
    {
        $driver = (string) config('services.ai.provider', 'gemini');

        if ($driver === 'fallback') {
            return null;
        }

        if ($driver === 'openai_compatible') {
            // المزود النصي المتوافق مع OpenAI لا يرسل المرفقات الثنائية الكبيرة مباشرة كـ inlineData
            if ($inlineAttachment !== null) {
                return null;
            }

            return $this->callOpenAiCompatible($prompt);
        }

        return $this->callGemini($prompt, $inlineAttachment);
    }

    /**
     * الاتصال بـ Gemini REST API (يدعم النصوص والـ PDF والصور مباشرة).
     *
     * @return array{provider: string, data: array<string, mixed>, meta: array<string, mixed>}|null
     */
    private function callGemini(string $prompt, ?array $inlineAttachment = null): ?array
    {
        $apiKey = trim((string) config('services.ai.gemini.api_key', ''));
        if ($apiKey === '') {
            return null;
        }

        $model = (string) config('services.ai.gemini.model', 'gemini-2.5-flash');
        $baseUrl = rtrim((string) config('services.ai.gemini.base_url', 'https://generativelanguage.googleapis.com/v1beta'), '/');
        $timeout = max(5, (int) config('services.ai.gemini.timeout', 25));

        $parts = [['text' => $prompt]];
        if ($inlineAttachment !== null && !empty($inlineAttachment['data'])) {
            $parts[] = [
                'inlineData' => [
                    'mimeType' => $inlineAttachment['mimeType'],
                    'data'     => $inlineAttachment['data'],
                ],
            ];
        }

        $url = "{$baseUrl}/models/{$model}:generateContent?key={$apiKey}";

        try {
            $response = Http::timeout($timeout)
                ->acceptJson()
                ->post($url, [
                    'contents' => [
                        ['role' => 'user', 'parts' => $parts],
                    ],
                    'generationConfig' => [
                        'responseMimeType' => 'application/json',
                        'temperature'      => 0.2,
                    ],
                ]);

            if (!$response->successful()) {
                Log::warning('Gemini API returned non-success status; falling back.', [
                    'status' => $response->status(),
                    'model'  => $model,
                ]);
                return null;
            }

            $body = $response->json();
            $rawText = (string) data_get($body, 'candidates.0.content.parts.0.text', '');
            $parsed = $this->decodeJsonSafely($rawText);

            if ($parsed === null) {
                Log::warning('Gemini API returned invalid JSON payload; falling back.', ['model' => $model]);
                return null;
            }

            return [
                'provider' => $model,
                'data'     => $parsed,
                'meta'     => [
                    'usageMetadata' => data_get($body, 'usageMetadata'),
                    'driver'        => 'gemini',
                ],
            ];
        } catch (\Throwable $e) {
            Log::warning('Gemini API request failed; falling back.', [
                'error' => $e->getMessage(),
                'model' => $model,
            ]);
            return null;
        }
    }

    /**
     * الاتصال بمزود بديل متوافق مع OpenAI (OpenRouter / DeepSeek / OpenCode).
     *
     * @return array{provider: string, data: array<string, mixed>, meta: array<string, mixed>}|null
     */
    private function callOpenAiCompatible(string $prompt): ?array
    {
        $apiKey = trim((string) config('services.ai.openai_compatible.api_key', ''));
        if ($apiKey === '') {
            return null;
        }

        $model = (string) config('services.ai.openai_compatible.model', 'deepseek/deepseek-chat');
        $baseUrl = rtrim((string) config('services.ai.openai_compatible.base_url', 'https://openrouter.ai/api/v1'), '/');
        $timeout = max(5, (int) config('services.ai.openai_compatible.timeout', 25));

        try {
            $response = Http::timeout($timeout)
                ->withToken($apiKey)
                ->acceptJson()
                ->post("{$baseUrl}/chat/completions", [
                    'model'           => $model,
                    'temperature'     => 0.2,
                    'response_format' => ['type' => 'json_object'],
                    'messages'        => [
                        [
                            'role'    => 'system',
                            'content' => 'أنت مستشار جودة مدرسية تقرأ الوثائق المنقّاة وتُرجع JSON فقط دون أي نص خارج JSON.',
                        ],
                        [
                            'role'    => 'user',
                            'content' => $prompt,
                        ],
                    ],
                ]);

            if (!$response->successful()) {
                Log::warning('OpenAI-compatible AI provider failed; falling back.', [
                    'status' => $response->status(),
                    'model'  => $model,
                ]);
                return null;
            }

            $body = $response->json();
            $rawText = (string) data_get($body, 'choices.0.message.content', '');
            $parsed = $this->decodeJsonSafely($rawText);

            if ($parsed === null) {
                return null;
            }

            return [
                'provider' => "openai-compatible:{$model}",
                'data'     => $parsed,
                'meta'     => [
                    'usage'  => data_get($body, 'usage'),
                    'driver' => 'openai_compatible',
                ],
            ];
        } catch (\Throwable $e) {
            Log::warning('OpenAI-compatible AI request failed; falling back.', ['error' => $e->getMessage()]);
            return null;
        }
    }

    /**
     * تفكيك استجابة JSON بأمان مع إزالة علامات <think> أو أسوار Markdown إن وجدت.
     *
     * @return array<string, mixed>|null
     */
    private function decodeJsonSafely(string $raw): ?array
    {
        $clean = trim($raw);
        if ($clean === '') {
            return null;
        }

        // إزالة كتل التفكير لـ DeepSeek-R1 إن وجدت
        $clean = (string) preg_replace('/<think>[\s\S]*?<\/think>/u', '', $clean);
        // إزالة أسوار ```json ... ```
        $clean = (string) preg_replace('/^```(?:json)?\s*|\s*```$/iu', '', trim($clean));

        $decoded = json_decode($clean, true);
        if (is_array($decoded)) {
            return $decoded;
        }

        // محاولة استخراج أول كائن JSON إن أحاطه نص إضافي
        if (preg_match('/\{[\s\S]*\}/u', $clean, $match)) {
            $decoded = json_decode($match[0], true);
            if (is_array($decoded)) {
                return $decoded;
            }
        }

        return null;
    }
}
