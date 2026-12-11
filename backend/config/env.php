<?php
declare(strict_types=1);

/**
 * PHP 7.4+ Polyfills for str_starts_with / str_ends_with / str_contains
 * (Ensures 100% compatibility on shared hosting running PHP 7.4 or 8.0+)
 */
if (!function_exists('str_starts_with')) {
    function str_starts_with(string $haystack, string $needle): bool
    {
        return $needle === '' || strncmp($haystack, $needle, strlen($needle)) === 0;
    }
}
if (!function_exists('str_ends_with')) {
    function str_ends_with(string $haystack, string $needle): bool
    {
        if ($needle === '') return true;
        $len = strlen($needle);
        return strlen($haystack) >= $len && substr_compare($haystack, $needle, -$len) === 0;
    }
}
if (!function_exists('str_contains')) {
    function str_contains(string $haystack, string $needle): bool
    {
        return $needle === '' || strpos($haystack, $needle) !== false;
    }
}

/**
 * CareSync AI - Lightweight .env Loader
 */
function loadEnvFile(string $path): void
{
    static $loaded = false;
    if ($loaded || !is_file($path) || !is_readable($path)) {
        return;
    }
    $loaded = true;

    $lines = file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    if (!is_array($lines)) {
        return;
    }

    foreach ($lines as $line) {
        $trimmed = trim($line);
        if ($trimmed === '' || str_starts_with($trimmed, '#')) {
            continue;
        }
        $pos = strpos($trimmed, '=');
        if ($pos === false) {
            continue;
        }
        $key = trim(substr($trimmed, 0, $pos));
        $val = trim(substr($trimmed, $pos + 1));

        if (
            (str_starts_with($val, '"') && str_ends_with($val, '"')) ||
            (str_starts_with($val, "'") && str_ends_with($val, "'"))
        ) {
            $val = substr($val, 1, -1);
        }

        if ($key !== '') {
            $_ENV[$key] = $val;
            putenv("{$key}={$val}");
        }
    }
}

function getEnvSetting(array $keys, ?string $default = null): ?string
{
    loadEnvFile(dirname(__DIR__, 2) . '/.env');
    foreach ($keys as $k) {
        if (isset($_ENV[$k]) && trim((string) $_ENV[$k]) !== '') {
            return trim((string) $_ENV[$k]);
        }
        $g = getenv($k);
        if ($g !== false && trim($g) !== '') {
            return trim($g);
        }
    }
    return $default;
}
