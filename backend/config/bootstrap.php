<?php
declare(strict_types=1);

ini_set('display_errors', '0');
ini_set('log_errors', '1');

/**
 * CareSync AI - API Bootstrap, Session & Response Helpers
 */

if (session_status() === PHP_SESSION_NONE) {
    session_set_cookie_params([
        'lifetime' => 86400 * 7,
        'path'     => '/',
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');

require_once __DIR__ . '/database.php';

function jsonSuccess(array $data = [], int $status = 200): void
{
    http_response_code($status);
    echo json_encode([
        'ok'   => true,
        'data' => $data,
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function jsonError(string $message, int $status = 400, array $details = []): void
{
    http_response_code($status);
    $payload = [
        'ok'    => false,
        'error' => $message,
    ];
    if (!empty($details)) {
        $payload['details'] = $details;
    }
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function getJsonBody(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return [];
    }
    $decoded = json_decode($raw, true);
    if (!is_array($decoded)) {
        jsonError('Invalid JSON payload.', 400);
    }
    return $decoded;
}

function computeNameParts(string $displayName): array
{
    $trimmed = trim($displayName);
    $parts = preg_split('/\s+/u', $trimmed, -1, PREG_SPLIT_NO_EMPTY) ?: [];
    $initials = '';
    foreach (array_slice($parts, 0, 2) as $p) {
        $initials .= mb_strtoupper(mb_substr($p, 0, 1));
    }
    if ($initials === '') {
        $initials = 'M';
    }
    if (count($parts) > 1) {
        $shortName = $parts[0] . ' ' . mb_strtoupper(mb_substr($parts[1], 0, 1)) . '.';
    } else {
        $shortName = $parts[0] ?? 'Mohatamim';
    }
    return ['initials' => $initials, 'shortName' => $shortName];
}

function getAuthenticatedUserId(): ?int
{
    if (!empty($_SESSION['caresync_user_id'])) {
        return (int) $_SESSION['caresync_user_id'];
    }
    return null;
}

function setAuthenticatedUserId(int $userId): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        session_regenerate_id(true);
    }
    $_SESSION['caresync_user_id'] = $userId;
    $_SESSION['caresync_signed_out'] = false;
}

function clearAuthenticatedSession(): void
{
    unset($_SESSION['caresync_user_id']);
    $_SESSION['caresync_signed_out'] = true;
}

function isExplicitlySignedOut(): bool
{
    return !empty($_SESSION['caresync_signed_out']);
}

/**
 * Resolve active authenticated user ID from PHP session (verified against MySQL).
 * Never auto-authenticates a default/demo user.
 */
function resolveSessionUserId(PDO $pdo, bool $allowAutoDemo = false): ?int
{
    $uid = getAuthenticatedUserId();
    if ($uid !== null) {
        $stmt = $pdo->prepare('SELECT id FROM users WHERE id = ? LIMIT 1');
        $stmt->execute([$uid]);
        if ($stmt->fetchColumn()) {
            return $uid;
        }
        unset($_SESSION['caresync_user_id']);
    }

    return null;
}
