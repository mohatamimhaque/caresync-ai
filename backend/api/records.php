<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/bootstrap.php';

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

try {
    $pdo = Database::getConnection();
    $userId = resolveSessionUserId($pdo, true);
    if ($userId === null) {
        jsonError('Authentication required.', 401);
    }

    if ($method === 'GET') {
        $stmt = $pdo->prepare('SELECT * FROM health_records WHERE user_id = ? ORDER BY sort_order ASC, id ASC');
        $stmt->execute([$userId]);
        $items = array_map(static function (array $r): array {
            return [
                'id'        => $r['client_id'],
                'date'      => $r['record_date'],
                'title'     => $r['title'],
                'category'  => $r['category'],
                'source'    => $r['source'],
                'details'   => (string) ($r['details'] ?? ''),
                'flagged'   => (bool) $r['flagged'],
                'confirmed' => (bool) $r['confirmed'],
            ];
        }, $stmt->fetchAll());
        jsonSuccess(['records' => $items]);
    }

    $body = getJsonBody();

    if ($method === 'POST') {
        $clientId = trim((string) ($body['id'] ?? ('rec-' . time())));
        $title    = trim((string) ($body['title'] ?? ''));
        if ($title === '') {
            jsonError('Record title is required.', 422);
        }
        $stmt = $pdo->prepare(
            'INSERT INTO health_records (user_id, client_id, record_date, title, category, source, details, flagged, confirmed)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute([
            $userId,
            $clientId,
            (string) ($body['date'] ?? date('Y-m-d H:i')),
            $title,
            (string) ($body['category'] ?? 'lab'),
            (string) ($body['source'] ?? 'patient'),
            (string) ($body['details'] ?? ''),
            !empty($body['flagged']) ? 1 : 0,
            !empty($body['confirmed']) ? 1 : 0,
        ]);
        jsonSuccess(['id' => $clientId], 201);
    }

    if ($method === 'DELETE') {
        $clientId = trim((string) ($_GET['id'] ?? ($body['id'] ?? '')));
        if ($clientId === '') {
            jsonError('Record id is required.', 422);
        }
        $stmt = $pdo->prepare('DELETE FROM health_records WHERE user_id = ? AND client_id = ?');
        $stmt->execute([$userId, $clientId]);
        jsonSuccess(['deleted' => $stmt->rowCount() > 0]);
    }

    jsonError('Method not allowed.', 405);
} catch (Throwable $e) {
    error_log('[CareSync records] ' . $e->getMessage());
    jsonError('Unable to process health records request.', 500);
}
