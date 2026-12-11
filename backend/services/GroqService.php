<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/env.php';

/**
 * CareSync AI - Shared Groq Chat Completions Client with JSON extraction & model fallback.
 */
class GroqService
{
    public static function getApiKey(): ?string
    {
        return getEnvSetting(['groq_key', 'GROQ_KEY', 'GROQ_API_KEY']);
    }

    public static function chatJson(array $messages, float $temperature = 0.25, int $maxTokens = 2200): array
    {
        $apiKey = self::getApiKey();
        if (!$apiKey) {
            throw new RuntimeException('Groq API key is not configured in .env.');
        }

        $primaryModel = getEnvSetting(['GROQ_MODEL', 'groq_model'], 'openai/gpt-oss-120b') ?: 'openai/gpt-oss-120b';
        try {
            $parsed = self::callModel($apiKey, $primaryModel, $messages, $temperature, $maxTokens, true);
            $parsed['__model'] = $primaryModel;
            return $parsed;
        } catch (Throwable $firstErr) {
            if ($primaryModel !== 'openai/gpt-oss-20b') {
                $parsed = self::callModel($apiKey, 'openai/gpt-oss-20b', $messages, $temperature, $maxTokens, true);
                $parsed['__model'] = 'openai/gpt-oss-20b';
                return $parsed;
            }
            throw $firstErr;
        }
    }

    private static function callModel(
        string $apiKey,
        string $model,
        array $messages,
        float $temperature,
        int $maxTokens,
        bool $forceJson
    ): array {
        $payload = [
            'model'       => $model,
            'messages'    => $messages,
            'temperature' => $temperature,
            'max_tokens'  => $maxTokens,
        ];
        if ($forceJson) {
            $payload['response_format'] = ['type' => 'json_object'];
        }

        $ch = curl_init('https://api.groq.com/openai/v1/chat/completions');
        if ($ch === false) {
            throw new RuntimeException('Failed to initialize cURL.');
        }

        $opts = [
            CURLOPT_POST           => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT        => 35,
            CURLOPT_CONNECTTIMEOUT => 10,
            CURLOPT_HTTPHEADER     => [
                'Authorization: Bearer ' . $apiKey,
                'Content-Type: application/json',
            ],
            CURLOPT_POSTFIELDS     => json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
        ];

        $caBundle = 'C:\\xampp\\apache\\bin\\curl-ca-bundle.crt';
        if (is_file($caBundle)) {
            $opts[CURLOPT_CAINFO] = $caBundle;
        }

        curl_setopt_array($ch, $opts);
        $raw = curl_exec($ch);
        $httpCode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curlErr = curl_error($ch);
        curl_close($ch);

        if ($raw === false) {
            throw new RuntimeException('Groq network error: ' . $curlErr);
        }

        $decoded = json_decode($raw, true);
        if ($httpCode < 200 || $httpCode >= 300) {
            if ($forceJson && $httpCode === 400) {
                return self::callModel($apiKey, $model, $messages, $temperature, $maxTokens, false);
            }
            $apiErr = is_array($decoded) && isset($decoded['error']['message'])
                ? (string) $decoded['error']['message']
                : "Groq API returned HTTP {$httpCode}";
            throw new RuntimeException($apiErr);
        }

        $content = (string) ($decoded['choices'][0]['message']['content'] ?? '');
        $trimmed = trim($content);
        if ($trimmed === '') {
            throw new RuntimeException('Empty response from Groq API.');
        }

        if (preg_match('/^```(?:json)?\s*([\s\S]+?)\s*```$/i', $trimmed, $m)) {
            $trimmed = trim($m[1]);
        }

        $parsed = json_decode($trimmed, true);
        if (!is_array($parsed) && preg_match('/\{[\s\S]*\}/', $trimmed, $jm)) {
            $parsed = json_decode($jm[0], true);
        }

        if (!is_array($parsed)) {
            return ['__raw' => $content];
        }
        return $parsed;
    }
}
