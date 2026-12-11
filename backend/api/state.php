<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/bootstrap.php';
require_once __DIR__ . '/../services/SeedService.php';
require_once __DIR__ . '/../services/StateService.php';

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = strtolower(trim((string) ($_GET['action'] ?? '')));

try {
    $pdo = Database::getConnection();

    if ($method === 'GET') {
        $userId = resolveSessionUserId($pdo, true);
        if ($userId === null) {
            jsonSuccess([
                'isAuthenticated' => false,
                'state'           => null,
            ]);
        }
        $state = StateService::loadUserState($pdo, $userId);
        jsonSuccess([
            'isAuthenticated' => true,
            'state'           => $state,
        ]);
    }

    if ($method === 'POST' && $action === 'reset') {
        $userId = resolveSessionUserId($pdo, true);
        if ($userId === null) {
            jsonError('Authentication required.', 401);
        }
        $body = getJsonBody();
        $rawLang = $body['language'] ?? 'en';
        $lang = in_array($rawLang, ['en', 'bn'], true) ? $rawLang : 'en';

        $pdo->beginTransaction();
        try {
            $stmt = $pdo->prepare('SELECT age, sex FROM users WHERE id = ? LIMIT 1');
            $stmt->execute([$userId]);
            $u = $stmt->fetch() ?: ['age' => 26, 'sex' => 'male'];

            $pdo->prepare('UPDATE users SET is_synthetic_demo = 1, language = ? WHERE id = ?')
                ->execute([$lang, $userId]);

            SeedService::seedUserClinicalData($pdo, $userId, (int) $u['age'], (string) $u['sex']);
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        $state = StateService::loadUserState($pdo, $userId);
        jsonSuccess(['state' => $state]);
    }

    if ($method === 'PUT' || $method === 'POST') {
        $userId = resolveSessionUserId($pdo, true);
        if ($userId === null) {
            jsonError('Authentication required.', 401);
        }
        $body = getJsonBody();
        StateService::saveUserState($pdo, $userId, $body);
        jsonSuccess(['saved' => true, 'timestamp' => date('c')]);
    }

    jsonError('Method not allowed.', 405);
} catch (Throwable $e) {
    error_log('[CareSync state] ' . $e->getMessage());
    jsonError('Unable to process state request.', 500);
}
