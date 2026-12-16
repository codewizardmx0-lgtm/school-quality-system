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
     * بيانات تشخيص آخر استدعاء للبوابة (latency_ms و fallback_reason) دون تغيير توقيع الاسترجاع.
     *
     * @var array<string, mixed>|null
     */
    private ?array $lastCallDiagnostics = null;

    /**
     * استرجاع بيانات تشخيص آخر استدعاء لبوابة الذكاء الاصطناعي.
     *
     * @return array<string, mixed>
     */
    public function getLastCallDiagnostics(): array
    {
        return $this->lastCallDiagnostics ?? [
            'driver'          => (string) config('services.ai.provider', 'gemini'),
            'model'           => 'deterministic-fallback',
            'endpoint_mode'   => 'none',
            'latency_ms'      => 0,
            'http_status'     => null,
            'fallback_reason' => null,
        ];
    }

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
            default             => (string) config('services.ai.gemini.model', 'gemini-3.5-flash-lite'),
        };

        return [
            'configuredDriver'   => $driver,
            'activeModel'        => $hasLiveKey ? $modelName : 'deterministic-fallback',
            'hasLiveKey'         => $hasLiveKey,
            'supportsBinary'     => false,
            'geminiEndpointMode' => $this->resolveGeminiEndpointMode($geminiKey),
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
        $startedAt = microtime(true);
        $driver = (string) config('services.ai.provider', 'gemini');
        $this->lastCallDiagnostics = [
            'driver'          => $driver,
            'model'           => 'deterministic-fallback',
            'endpoint_mode'   => 'none',
            'latency_ms'      => 0,
            'http_status'     => null,
            'fallback_reason' => null,
        ];

        if ($driver === 'fallback') {
            $this->lastCallDiagnostics['fallback_reason'] = 'forced_fallback_driver';
            return null;
        }

        if ($driver === 'openai_compatible') {
            // المزود النصي المتوافق مع OpenAI لا يرسل المرفقات الثنائية الكبيرة مباشرة كـ inlineData
            if ($inlineAttachment !== null) {
                $this->lastCallDiagnostics['fallback_reason'] = 'inline_attachment_unsupported';
                return null;
            }

            return $this->callOpenAiCompatible($prompt, $startedAt);
        }

        return $this->callGemini($prompt, $inlineAttachment, $startedAt);
    }

    /**
     * الاتصال بـ Gemini REST API (يدعم النصوص والـ PDF والصور مباشرة).
     *
     * @return array{provider: string, data: array<string, mixed>, meta: array<string, mixed>}|null
     */
    private function callGemini(string $prompt, ?array $inlineAttachment = null, ?float $startedAt = null): ?array
    {
        $startedAt ??= microtime(true);
        $apiKey = trim((string) config('services.ai.gemini.api_key', ''));
        if ($apiKey === '') {
            $this->lastCallDiagnostics = [
                'driver'          => 'gemini',
                'model'           => 'deterministic-fallback',
                'endpoint_mode'   => 'none',
                'latency_ms'      => (int) round((microtime(true) - $startedAt) * 1000),
                'http_status'     => null,
                'fallback_reason' => 'missing_api_key',
            ];
            return null;
        }

        $model = (string) config('services.ai.gemini.model', 'gemini-3.5-flash-lite');
        $baseUrl = rtrim((string) config('services.ai.gemini.base_url', 'https://generativelanguage.googleapis.com/v1beta'), '/');
        if ($baseUrl === '') {
            $baseUrl = 'https://generativelanguage.googleapis.com/v1beta';
        }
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

        $payload = [
            'contents' => [
                ['role' => 'user', 'parts' => $parts],
            ],
            'generationConfig' => [
                'responseMimeType' => 'application/json',
                'temperature'      => 0.2,
            ],
        ];

        $attempt = $this->postGeminiRequest($baseUrl, $model, $apiKey, $timeout, $payload);

        // إذا أرجع النموذج 404 (انتهاء دعم إصدار قديم للمفاتيح الجديدة)، نعيد المحاولة بالإصدار الحالي الموصى به
        if ($attempt !== null && $attempt['status'] === 404 && $model !== 'gemini-3.5-flash-lite') {
            $model = 'gemini-3.5-flash-lite';
            $attempt = $this->postGeminiRequest($baseUrl, $model, $apiKey, $timeout, $payload);
        }

        // إذا كان المفتاح AQ. وحُظر في AI Studio (401/403) نجرب نقطة Vertex AI Express تلقائياً
        if (
            $attempt !== null
            && in_array($attempt['status'], [401, 403], true)
            && str_starts_with($apiKey, 'AQ.')
            && $baseUrl === 'https://generativelanguage.googleapis.com/v1beta'
        ) {
            $baseUrl = 'https://aiplatform.googleapis.com/v1/publishers/google';
            $attempt = $this->postGeminiRequest($baseUrl, $model, $apiKey, $timeout, $payload);
        }

        $endpointMode = str_contains($baseUrl, 'aiplatform.googleapis.com') ? 'vertex-express' : 'ai-studio';

        if ($attempt === null || !$attempt['ok']) {
            $httpStatus = $attempt['status'] ?? null;
            $reason = match (true) {
                $attempt === null  => 'network_or_timeout',
                $httpStatus === 429 => 'quota_429',
                default            => 'http_' . $httpStatus,
            };
            $this->lastCallDiagnostics = [
                'driver'          => 'gemini',
                'model'           => $model,
                'endpoint_mode'   => $endpointMode,
                'latency_ms'      => (int) round((microtime(true) - $startedAt) * 1000),
                'http_status'     => $httpStatus,
                'fallback_reason' => $reason,
            ];
            if ($attempt !== null) {
                Log::warning('Gemini API returned non-success status; falling back.', [
                    'status' => $attempt['status'],
                    'model'  => $model,
                ]);
            }
            return null;
        }

        $body = $attempt['body'];
        $rawText = collect(data_get($body, 'candidates.0.content.parts', []))
            ->filter(fn ($part) => empty($part['thought']) && isset($part['text']))
            ->pluck('text')
            ->implode("\n");

        $parsed = $this->decodeJsonSafely($rawText);

        if ($parsed === null) {
            $this->lastCallDiagnostics = [
                'driver'          => 'gemini',
                'model'           => $model,
                'endpoint_mode'   => $endpointMode,
                'latency_ms'      => (int) round((microtime(true) - $startedAt) * 1000),
                'http_status'     => $attempt['status'],
                'fallback_reason' => 'invalid_json',
            ];
            Log::warning('Gemini API returned invalid JSON payload; falling back.', ['model' => $model]);
            return null;
        }

        $latencyMs = (int) round((microtime(true) - $startedAt) * 1000);
        $this->lastCallDiagnostics = [
            'driver'          => 'gemini',
            'model'           => $model,
            'endpoint_mode'   => $endpointMode,
            'latency_ms'      => $latencyMs,
            'http_status'     => $attempt['status'],
            'fallback_reason' => null,
        ];

        return [
            'provider' => $model,
            'data'     => $parsed,
            'meta'     => [
                'usageMetadata' => data_get($body, 'usageMetadata'),
                'driver'        => 'gemini',
                'endpointMode'  => $endpointMode,
                'latency_ms'    => $latencyMs,
            ],
        ];
    }

    /**
     * @param  array<string, mixed> $payload
     * @return array{ok: bool, status: int, body: array<string, mixed>}|null
     */
    private function postGeminiRequest(string $baseUrl, string $model, string $apiKey, int $timeout, array $payload): ?array
    {
        $url = "{$baseUrl}/models/{$model}:generateContent?key={$apiKey}";

        try {
            $response = Http::timeout($timeout)->acceptJson()->post($url, $payload);
            return [
                'ok'     => $response->successful(),
                'status' => $response->status(),
                'body'   => $response->json() ?? [],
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
    private function callOpenAiCompatible(string $prompt, ?float $startedAt = null): ?array
    {
        $startedAt ??= microtime(true);
        $apiKey = trim((string) config('services.ai.openai_compatible.api_key', ''));
        if ($apiKey === '') {
            $this->lastCallDiagnostics = [
                'driver'          => 'openai_compatible',
                'model'           => 'deterministic-fallback',
                'endpoint_mode'   => 'openai-compatible',
                'latency_ms'      => (int) round((microtime(true) - $startedAt) * 1000),
                'http_status'     => null,
                'fallback_reason' => 'missing_api_key',
            ];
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
                $status = $response->status();
                $this->lastCallDiagnostics = [
                    'driver'          => 'openai_compatible',
                    'model'           => $model,
                    'endpoint_mode'   => 'openai-compatible',
                    'latency_ms'      => (int) round((microtime(true) - $startedAt) * 1000),
                    'http_status'     => $status,
                    'fallback_reason' => $status === 429 ? 'quota_429' : "http_{$status}",
                ];
                Log::warning('OpenAI-compatible AI provider failed; falling back.', [
                    'status' => $status,
                    'model'  => $model,
                ]);
                return null;
            }

            $body = $response->json();
            $rawText = (string) data_get($body, 'choices.0.message.content', '');
            $parsed = $this->decodeJsonSafely($rawText);

            if ($parsed === null) {
                $this->lastCallDiagnostics = [
                    'driver'          => 'openai_compatible',
                    'model'           => $model,
                    'endpoint_mode'   => 'openai-compatible',
                    'latency_ms'      => (int) round((microtime(true) - $startedAt) * 1000),
                    'http_status'     => $response->status(),
                    'fallback_reason' => 'invalid_json',
                ];
                return null;
            }

            $latencyMs = (int) round((microtime(true) - $startedAt) * 1000);
            $this->lastCallDiagnostics = [
                'driver'          => 'openai_compatible',
                'model'           => $model,
                'endpoint_mode'   => 'openai-compatible',
                'latency_ms'      => $latencyMs,
                'http_status'     => $response->status(),
                'fallback_reason' => null,
            ];

            return [
                'provider' => "openai-compatible:{$model}",
                'data'     => $parsed,
                'meta'     => [
                    'usage'      => data_get($body, 'usage'),
                    'driver'     => 'openai_compatible',
                    'latency_ms' => $latencyMs,
                ],
            ];
        } catch (\Throwable $e) {
            $this->lastCallDiagnostics = [
                'driver'          => 'openai_compatible',
                'model'           => $model,
                'endpoint_mode'   => 'openai-compatible',
                'latency_ms'      => (int) round((microtime(true) - $startedAt) * 1000),
                'http_status'     => null,
                'fallback_reason' => 'network_or_timeout',
            ];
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

    private function resolveGeminiEndpointMode(string $apiKey): string
    {
        $trimmed = trim($apiKey);
        if ($trimmed === '') {
            return 'none';
        }

        $configuredBase = rtrim((string) config('services.ai.gemini.base_url', ''), '/');
        if (str_contains($configuredBase, 'aiplatform.googleapis.com')) {
            return 'vertex-express';
        }

        return str_starts_with($trimmed, 'AQ.') ? 'ai-studio-aq' : 'ai-studio';
    }
}
