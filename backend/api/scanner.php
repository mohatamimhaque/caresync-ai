<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/bootstrap.php';

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

try {
    $pdo = Database::getConnection();
    $userId = resolveSessionUserId($pdo, false);
    if ($userId === null) {
        jsonError('Authentication required.', 401);
    }

    if ($method === 'GET') {
        $stmt = $pdo->prepare('SELECT id, file_name, ocr_status, extracted_json, imported_to_meds, created_at FROM prescription_scans WHERE user_id = ? ORDER BY id DESC LIMIT 20');
        $stmt->execute([$userId]);
        $scans = array_map(static function (array $r): array {
            return [
                'id'             => (int) $r['id'],
                'fileName'       => $r['file_name'],
                'ocrStatus'      => $r['ocr_status'],
                'extracted'      => json_decode((string) ($r['extracted_json'] ?? '[]'), true) ?: [],
                'importedToMeds' => (bool) $r['imported_to_meds'],
                'createdAt'      => $r['created_at'],
            ];
        }, $stmt->fetchAll());
        jsonSuccess(['scans' => $scans]);
    }

    if ($method === 'POST') {
        $body = getJsonBody();
        $fileName = trim((string) ($body['fileName'] ?? 'prescription-scan.jpg'));
        $extracted = is_array($body['extracted'] ?? null) ? $body['extracted'] : [];
        $imported = !empty($body['importedToMeds']) ? 1 : 0;
        $status = $imported ? 'imported' : 'processed';

        $stmt = $pdo->prepare(
            'INSERT INTO prescription_scans (user_id, file_name, ocr_status, extracted_json, imported_to_meds)
             VALUES (?, ?, ?, ?, ?)'
        );
        $stmt->execute([
            $userId,
            $fileName,
            $status,
            json_encode($extracted, JSON_UNESCAPED_UNICODE),
            $imported,
        ]);

        jsonSuccess(['scanId' => (int) $pdo->lastInsertId(), 'saved' => true], 201);
    }

    jsonError('Method not allowed.', 405);
} catch (Throwable $e) {
    error_log('[CareSync scanner] ' . $e->getMessage());
    jsonError('Unable to process scanner request.', 500);
}
