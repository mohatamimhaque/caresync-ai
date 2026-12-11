<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/bootstrap.php';

try {
    $pdo = Database::getConnection();
    $pdo->query('SELECT 1')->fetchColumn();

    jsonSuccess([
        'status'    => 'healthy',
        'service'   => 'CareSync AI API',
        'timestamp' => date('c'),
    ]);
} catch (Throwable $e) {
    jsonError('Service temporarily unavailable.', 503);
}
