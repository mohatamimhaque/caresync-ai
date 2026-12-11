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
        $stmt = $pdo->prepare('SELECT * FROM vitals_series WHERE user_id = ? ORDER BY reading_date ASC');
        $stmt->execute([$userId]);
        $vitals = array_map(static function (array $r): array {
            return [
                'date'       => $r['reading_date'],
                'systolic'   => (int) $r['systolic'],
                'diastolic'  => (int) $r['diastolic'],
                'hr'         => (int) $r['hr'],
                'adherence'  => (int) $r['adherence'],
                'glucose'    => (int) $r['glucose'],
                'bloodCount' => (int) $r['blood_count'],
            ];
        }, $stmt->fetchAll());
        jsonSuccess(['vitalsSeries' => $vitals]);
    }

    if ($method === 'POST') {
        $body = getJsonBody();
        $date = trim((string) ($body['date'] ?? date('Y-m-d')));
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) {
            jsonError('Invalid reading date. Expected YYYY-MM-DD.', 422);
        }
        $parsedDate = DateTimeImmutable::createFromFormat('!Y-m-d', $date);
        if (!$parsedDate || $parsedDate->format('Y-m-d') !== $date) {
            jsonError('Invalid reading date. Expected a valid calendar date in YYYY-MM-DD format.', 422);
        }
        $sys  = (int) ($body['systolic'] ?? 0);
        $dia  = (int) ($body['diastolic'] ?? 0);
        $hr   = (int) ($body['hr'] ?? 0);
        if ($sys < 70 || $sys > 250 || $dia < 40 || $dia > 150 || $dia >= $sys) {
            jsonError('Invalid blood pressure reading.', 422);
        }
        $stmt = $pdo->prepare(
            'INSERT INTO vitals_series (user_id, reading_date, systolic, diastolic, hr, adherence, glucose, blood_count)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
               systolic = VALUES(systolic), diastolic = VALUES(diastolic), hr = VALUES(hr),
               adherence = VALUES(adherence), glucose = VALUES(glucose), blood_count = VALUES(blood_count)'
        );
        $stmt->execute([
            $userId,
            $date,
            $sys,
            $dia,
            $hr ?: 72,
            (int) ($body['adherence'] ?? 92),
            (int) ($body['glucose'] ?? 95),
            (int) ($body['bloodCount'] ?? 9456),
        ]);
        jsonSuccess(['date' => $date, 'saved' => true], 201);
    }

    jsonError('Method not allowed.', 405);
} catch (Throwable $e) {
    error_log('[CareSync vitals] ' . $e->getMessage());
    jsonError('Unable to process vitals request.', 500);
}
