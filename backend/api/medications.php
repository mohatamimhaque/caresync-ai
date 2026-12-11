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
        $stmt = $pdo->prepare('SELECT * FROM medications WHERE user_id = ? ORDER BY sort_order ASC, id ASC');
        $stmt->execute([$userId]);
        $items = array_map(static function (array $r): array {
            return [
                'id'               => $r['client_id'],
                'name'             => $r['name'],
                'dosage'           => $r['dosage'],
                'frequency'        => $r['frequency'],
                'nextDose'         => $r['next_dose'],
                'active'           => (bool) $r['active'],
                'patientConfirmed' => (bool) $r['patient_confirmed'],
                'adherencePct'     => (int) $r['adherence_pct'],
                'takenToday'       => (bool) $r['taken_today'],
                'lastUpdated'      => $r['last_updated'],
                'labelWarnings'    => (string) ($r['label_warnings'] ?? ''),
                'questions'        => json_decode((string) ($r['questions_json'] ?? '[]'), true) ?: [],
            ];
        }, $stmt->fetchAll());
        jsonSuccess(['medications' => $items]);
    }

    $body = getJsonBody();

    if ($method === 'POST') {
        $clientId = trim((string) ($body['id'] ?? ('med-' . time())));
        $name     = trim((string) ($body['name'] ?? ''));
        if ($name === '') {
            jsonError('Medication name is required.', 422);
        }
        $stmt = $pdo->prepare(
            'INSERT INTO medications (user_id, client_id, name, dosage, frequency, next_dose, active, patient_confirmed, adherence_pct, taken_today, last_updated, label_warnings, questions_json)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute([
            $userId,
            $clientId,
            $name,
            (string) ($body['dosage'] ?? ''),
            (string) ($body['frequency'] ?? ''),
            (string) ($body['nextDose'] ?? ''),
            !empty($body['active']) ? 1 : 0,
            !empty($body['patientConfirmed']) ? 1 : 0,
            max(0, min(100, (int) ($body['adherencePct'] ?? 90))),
            !empty($body['takenToday']) ? 1 : 0,
            (string) ($body['lastUpdated'] ?? date('Y-m-d H:i')),
            (string) ($body['labelWarnings'] ?? ''),
            json_encode(is_array($body['questions'] ?? null) ? $body['questions'] : [], JSON_UNESCAPED_UNICODE),
        ]);
        jsonSuccess(['id' => $clientId], 201);
    }

    if ($method === 'PUT') {
        $clientId = trim((string) ($body['id'] ?? ($_GET['id'] ?? '')));
        if ($clientId === '') {
            jsonError('Medication id is required.', 422);
        }
        $stmt = $pdo->prepare(
            'UPDATE medications
             SET name = ?, dosage = ?, frequency = ?, next_dose = ?, active = ?,
                 patient_confirmed = ?, adherence_pct = ?, taken_today = ?, last_updated = ?, label_warnings = ?
             WHERE user_id = ? AND client_id = ?'
        );
        $stmt->execute([
            (string) ($body['name'] ?? ''),
            (string) ($body['dosage'] ?? ''),
            (string) ($body['frequency'] ?? ''),
            (string) ($body['nextDose'] ?? ''),
            !empty($body['active']) ? 1 : 0,
            !empty($body['patientConfirmed']) ? 1 : 0,
            max(0, min(100, (int) ($body['adherencePct'] ?? 90))),
            !empty($body['takenToday']) ? 1 : 0,
            (string) ($body['lastUpdated'] ?? date('Y-m-d H:i')),
            (string) ($body['labelWarnings'] ?? ''),
            $userId,
            $clientId,
        ]);
        jsonSuccess(['updated' => $stmt->rowCount() > 0]);
    }

    if ($method === 'DELETE') {
        $clientId = trim((string) ($_GET['id'] ?? ($body['id'] ?? '')));
        if ($clientId === '') {
            jsonError('Medication id is required.', 422);
        }
        $stmt = $pdo->prepare('DELETE FROM medications WHERE user_id = ? AND client_id = ?');
        $stmt->execute([$userId, $clientId]);
        jsonSuccess(['deleted' => $stmt->rowCount() > 0]);
    }

    jsonError('Method not allowed.', 405);
} catch (Throwable $e) {
    error_log('[CareSync medications] ' . $e->getMessage());
    jsonError('Unable to process medications request.', 500);
}
