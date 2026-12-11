<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/bootstrap.php';
require_once __DIR__ . '/../services/StateService.php';

try {
    $pdo = Database::getConnection();
    $userId = resolveSessionUserId($pdo, true);
    if ($userId === null) {
        jsonError('Authentication required.', 401);
    }
    $state = StateService::loadUserState($pdo, $userId);
    header('Content-Disposition: attachment; filename="caresync-export-' . date('Y-m-d') . '.json"');
    echo json_encode($state, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
} catch (Throwable $e) {
    error_log('[CareSync export] ' . $e->getMessage());
    jsonError('Unable to export health data.', 500);
}
