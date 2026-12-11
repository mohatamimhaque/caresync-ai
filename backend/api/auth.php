<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/bootstrap.php';
require_once __DIR__ . '/../services/SeedService.php';
require_once __DIR__ . '/../services/StateService.php';

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = strtolower(trim((string) ($_GET['action'] ?? 'me')));

try {
    $pdo = Database::getConnection();

    if ($method === 'GET' && $action === 'me') {
        $userId = resolveSessionUserId($pdo, true);
        if ($userId === null) {
            jsonSuccess([
                'isAuthenticated' => false,
                'user'            => null,
            ]);
        }
        $state = StateService::loadUserState($pdo, $userId);
        jsonSuccess([
            'isAuthenticated' => true,
            'state'           => $state,
        ]);
    }

    if ($method !== 'POST') {
        jsonError('Method not allowed.', 405);
    }

    $body = getJsonBody();

    if ($action === 'logout') {
        clearAuthenticatedSession();
        jsonSuccess(['isAuthenticated' => false]);
    }

    if ($action === 'login') {
        $identifier = trim((string) ($body['identifier'] ?? ''));
        $password = (string) ($body['password'] ?? '');

        if ($identifier === '' || $password === '') {
            jsonError('Invalid credentials.', 401);
        }

        $cleanPhone = preg_replace('/\s+/', '', $identifier);
        $stmt = $pdo->prepare(
            "SELECT * FROM users WHERE LOWER(email) = LOWER(?) OR REPLACE(phone, ' ', '') = ? LIMIT 1"
        );
        $stmt->execute([$identifier, $cleanPhone]);
        $user = $stmt->fetch();

        if (!$user || !password_verify($password, $user['password_hash'])) {
            jsonError('Invalid email/phone or password.', 401);
        }

        setAuthenticatedUserId((int) $user['id']);
        $state = StateService::loadUserState($pdo, (int) $user['id']);
        jsonSuccess(['state' => $state]);
    }

    if ($action === 'signup') {
        $displayName = trim((string) ($body['displayName'] ?? ''));
        $email       = strtolower(trim((string) ($body['email'] ?? '')));
        $phone       = trim((string) ($body['phone'] ?? ''));
        $age         = max(1, min(120, (int) ($body['age'] ?? 26)));
        $rawSex      = $body['sex'] ?? 'male';
        $sex         = in_array($rawSex, ['male', 'female', 'other'], true) ? $rawSex : 'male';
        $bloodGroup  = trim((string) ($body['bloodGroup'] ?? 'B+')) ?: 'B+';
        $password    = (string) ($body['password'] ?? '');

        if ($displayName === '' || $email === '' || $phone === '') {
            jsonError('Full name, email, and phone are required.', 422);
        }
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            jsonError('Please enter a valid email address.', 422);
        }
        if (strlen($password) < 6) {
            jsonError('Password must be at least 6 characters.', 422);
        }

        $check = $pdo->prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1');
        $check->execute([$email]);
        if ($check->fetchColumn()) {
            jsonError('An account with this email already exists.', 409);
        }

        $parts = computeNameParts($displayName);
        $hash  = password_hash($password, PASSWORD_BCRYPT);

        $pdo->beginTransaction();
        try {
            $stmt = $pdo->prepare(
                'INSERT INTO users (display_name, initials, short_name, email, phone, password_hash, age, sex, blood_group, emergency_contact_name, emergency_contact_phone, is_synthetic_demo)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)'
            );
            $stmt->execute([
                $displayName,
                $parts['initials'],
                $parts['shortName'],
                $email,
                $phone,
                $hash,
                $age,
                $sex,
                $bloodGroup,
                $displayName,
                $phone,
            ]);
            $newUserId = (int) $pdo->lastInsertId();

            SeedService::initializeNewUser($pdo, $newUserId, $age, $sex);
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        setAuthenticatedUserId($newUserId);
        $state = StateService::loadUserState($pdo, $newUserId);
        jsonSuccess(['state' => $state], 201);
    }

    jsonError('Unknown auth action.', 400);
} catch (Throwable $e) {
    error_log('[CareSync auth] ' . $e->getMessage());
    jsonError('Authentication service temporarily unavailable.', 500);
}
