<?php
declare(strict_types=1);

require_once __DIR__ . '/SeedService.php';

/**
 * CareSync AI - Hydrates and persists normalized clinical state across MySQL tables.
 */
class StateService
{
    public static function loadUserState(PDO $pdo, int $userId): array
    {
        $stmt = $pdo->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
        $stmt->execute([$userId]);
        $user = $stmt->fetch();
        if (!$user) {
            throw new RuntimeException('User record not found.');
        }

        // Settings
        $stmt = $pdo->prepare('SELECT * FROM user_settings WHERE user_id = ? LIMIT 1');
        $stmt->execute([$userId]);
        $settingsRow = $stmt->fetch() ?: [];

        // Vitals
        $stmt = $pdo->prepare('SELECT * FROM vitals_series WHERE user_id = ? ORDER BY reading_date ASC');
        $stmt->execute([$userId]);
        $vitalsSeries = array_map(static function (array $r): array {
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

        // Lab results
        $stmt = $pdo->prepare('SELECT * FROM lab_results WHERE user_id = ? ORDER BY sort_order ASC, id ASC');
        $stmt->execute([$userId]);
        $labResults = array_map(static function (array $r): array {
            return [
                'id'          => $r['client_id'],
                'testName'    => $r['test_name'],
                'date'        => $r['test_date'],
                'result'      => $r['result_value'],
                'unit'        => $r['unit'],
                'status'      => $r['status'],
                'statusLabel' => $r['status_label'],
            ];
        }, $stmt->fetchAll());

        // Weight history
        $stmt = $pdo->prepare('SELECT * FROM weight_history WHERE user_id = ? ORDER BY recorded_date ASC');
        $stmt->execute([$userId]);
        $weightHistory = array_map(static function (array $r): array {
            return [
                'date' => $r['recorded_date'],
                'kg'   => (float) $r['weight_kg'],
            ];
        }, $stmt->fetchAll());

        // Consultation
        $stmt = $pdo->prepare('SELECT * FROM consultations WHERE user_id = ? ORDER BY id DESC LIMIT 1');
        $stmt->execute([$userId]);
        $consultRow = $stmt->fetch();
        $consultation = $consultRow ? [
            'doctorName'   => $consultRow['doctor_name'],
            'specialty'    => $consultRow['specialty'],
            'mode'         => $consultRow['mode'],
            'scheduledIso' => $consultRow['scheduled_iso'],
            'days'         => (int) $consultRow['days_left'],
            'hours'        => (int) $consultRow['hours_left'],
            'mins'         => (int) $consultRow['mins_left'],
        ] : null;

        // Medications
        $stmt = $pdo->prepare('SELECT * FROM medications WHERE user_id = ? ORDER BY sort_order ASC, id ASC');
        $stmt->execute([$userId]);
        $medications = array_map(static function (array $r): array {
            $questions = json_decode((string) ($r['questions_json'] ?? '[]'), true);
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
                'questions'        => is_array($questions) ? $questions : [],
            ];
        }, $stmt->fetchAll());

        // Health records
        $stmt = $pdo->prepare('SELECT * FROM health_records WHERE user_id = ? ORDER BY sort_order ASC, id ASC');
        $stmt->execute([$userId]);
        $records = array_map(static function (array $r): array {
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

        // Notifications
        $stmt = $pdo->prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY sort_order ASC, id ASC');
        $stmt->execute([$userId]);
        $notifications = array_map(static function (array $r): array {
            return [
                'id'        => $r['client_id'],
                'title'     => $r['title'],
                'body'      => $r['body'],
                'timestamp' => $r['timestamp_label'],
                'severity'  => $r['severity'],
                'read'      => (bool) $r['is_read'],
            ];
        }, $stmt->fetchAll());

        // Emergency alert
        $stmt = $pdo->prepare('SELECT * FROM emergency_alerts WHERE user_id = ? AND is_active = 1 ORDER BY id DESC LIMIT 1');
        $stmt->execute([$userId]);
        $emRow = $stmt->fetch();
        $emergencyAlert = $emRow ? [
            'title' => $emRow['title'],
            'body'  => $emRow['body'],
        ] : null;

        // Chat threads & messages
        $stmt = $pdo->prepare('SELECT * FROM chat_threads WHERE user_id = ? ORDER BY sort_order ASC, id ASC');
        $stmt->execute([$userId]);
        $threadRows = $stmt->fetchAll();

        $msgStmt = $pdo->prepare('SELECT * FROM chat_messages WHERE thread_id = ? ORDER BY sort_order ASC, id ASC');
        $chatThreads = [];
        foreach ($threadRows as $tr) {
            $msgStmt->execute([(int) $tr['id']]);
            $messages = [];
            foreach ($msgStmt->fetchAll() as $mr) {
                $msg = [
                    'id'        => $mr['client_id'],
                    'role'      => $mr['role'],
                    'text'      => $mr['message_text'],
                    'timestamp' => $mr['timestamp_label'],
                ];
                if ($mr['context_referenced_json'] !== null) {
                    $msg['contextReferenced'] = json_decode($mr['context_referenced_json'], true) ?: [];
                }
                if ($mr['safety_warning'] !== null) {
                    $msg['safetyWarning'] = $mr['safety_warning'];
                }
                if ($mr['questions_for_clinician_json'] !== null) {
                    $msg['questionsForClinician'] = json_decode($mr['questions_for_clinician_json'], true) ?: [];
                }
                if ($mr['citations_json'] !== null) {
                    $decodedMeta = json_decode($mr['citations_json'], true);
                    if (is_array($decodedMeta) && isset($decodedMeta['followUps'])) {
                        $msg['suggestedFollowUps'] = is_array($decodedMeta['followUps']) ? $decodedMeta['followUps'] : [];
                        $msg['provider'] = $decodedMeta['provider'] ?? 'groq';
                        $msg['model'] = $decodedMeta['model'] ?? '';
                        $msg['emergencyEscalation'] = is_array($decodedMeta['emergencyEscalation'] ?? null)
                            ? $decodedMeta['emergencyEscalation']
                            : ['triggered' => false];
                        $msg['citations'] = [];
                    } else {
                        $msg['citations'] = is_array($decodedMeta) ? $decodedMeta : [];
                    }
                }
                if ($mr['privacy_audit_json'] !== null) {
                    $msg['privacyAudit'] = json_decode($mr['privacy_audit_json'], true);
                }
                $messages[] = $msg;
            }
            $chatThreads[] = [
                'id'         => $tr['client_id'],
                'sessionKey' => $tr['session_key'] ?? '',
                'title'      => $tr['title'],
                'updatedAt'  => $tr['updated_at_label'],
                'messages'   => $messages,
            ];
        }

        // Digital twin
        $stmt = $pdo->prepare('SELECT * FROM digital_twin_profiles WHERE user_id = ? LIMIT 1');
        $stmt->execute([$userId]);
        $dtRow = $stmt->fetch() ?: [];

        $activeThreadId = $user['active_thread_client_id'] ?: ($chatThreads[0]['id'] ?? null);

        return [
            'language'         => $user['language'] ?: 'en',
            'sidebarCollapsed' => (bool) $user['sidebar_collapsed'],
            'isSyntheticDemo'  => (bool) $user['is_synthetic_demo'],
            'auth'             => [
                'isAuthenticated'  => true,
                'currentUserEmail' => $user['email'],
                'users'            => [],
            ],
            'profile' => [
                'displayName'           => $user['display_name'],
                'initials'              => $user['initials'],
                'shortName'             => $user['short_name'],
                'age'                   => (int) $user['age'],
                'sex'                   => $user['sex'],
                'bloodGroup'            => $user['blood_group'],
                'phone'                 => $user['phone'],
                'email'                 => $user['email'],
                'emergencyContactName'  => $user['emergency_contact_name'],
                'emergencyContactPhone' => $user['emergency_contact_phone'],
            ],
            'settings' => [
                'piiRedactionEnabled' => isset($settingsRow['pii_redaction_enabled']) ? (bool) $settingsRow['pii_redaction_enabled'] : true,
                'doseReminders'       => isset($settingsRow['dose_reminders']) ? (bool) $settingsRow['dose_reminders'] : true,
                'safetyAlerts'        => isset($settingsRow['safety_alerts']) ? (bool) $settingsRow['safety_alerts'] : true,
                'wearableConnected'   => isset($settingsRow['wearable_connected']) ? (bool) $settingsRow['wearable_connected'] : true,
                'wearableDeviceName'  => $settingsRow['wearable_device_name'] ?? 'PulseBand Series 4 (Synthetic Demo)',
                'wearableLastSync'    => $settingsRow['wearable_last_sync'] ?? '2026-12-05 08:15',
            ],
            'vitalsSeries'   => $vitalsSeries,
            'labResults'     => $labResults,
            'weightHistory'  => $weightHistory,
            'weightTargetKg' => (float) $user['weight_target_kg'],
            'consultation'   => $consultation,
            'medications'    => $medications,
            'records'        => $records,
            'notifications'  => $notifications,
            'emergencyAlert' => $emergencyAlert,
            'chatThreads'    => $chatThreads,
            'activeThreadId' => $activeThreadId,
            'digitalTwin'    => [
                'age'              => isset($dtRow['age']) ? (int) $dtRow['age'] : (int) $user['age'],
                'sex'              => $dtRow['sex'] ?? $user['sex'],
                'systolicBp'       => isset($dtRow['systolic_bp']) ? (int) $dtRow['systolic_bp'] : 132,
                'totalChol'        => isset($dtRow['total_chol']) ? (int) $dtRow['total_chol'] : 178,
                'hdlChol'          => isset($dtRow['hdl_chol']) ? (int) $dtRow['hdl_chol'] : 52,
                'smoker'           => isset($dtRow['smoker']) ? (bool) $dtRow['smoker'] : false,
                'diabetes'         => isset($dtRow['diabetes']) ? (bool) $dtRow['diabetes'] : true,
                'adherencePct'     => isset($dtRow['adherence_pct']) ? (int) $dtRow['adherence_pct'] : 92,
                'walkingMinutes'   => isset($dtRow['walking_minutes']) ? (int) $dtRow['walking_minutes'] : 25,
                'smokingCessation' => isset($dtRow['smoking_cessation']) ? (bool) $dtRow['smoking_cessation'] : false,
                'targetSystolicBp' => isset($dtRow['target_systolic_bp']) ? (int) $dtRow['target_systolic_bp'] : 124,
            ],
        ];
    }

    public static function saveUserState(PDO $pdo, int $userId, array $payload): void
    {
        $pdo->beginTransaction();
        try {
            // 1. User profile & preferences
            $profile = is_array($payload['profile'] ?? null) ? $payload['profile'] : [];
            $displayName = trim((string) ($profile['displayName'] ?? ''));
            if ($displayName !== '') {
                $parts = computeNameParts($displayName);
                $rawSex = $profile['sex'] ?? 'male';
                $sex = in_array($rawSex, ['male', 'female', 'other'], true) ? $rawSex : 'male';
                $stmt = $pdo->prepare(
                    'UPDATE users
                     SET display_name = ?, initials = ?, short_name = ?, phone = ?,
                         age = ?, sex = ?, blood_group = ?,
                         emergency_contact_name = ?, emergency_contact_phone = ?
                     WHERE id = ?'
                );
                $stmt->execute([
                    $displayName,
                    (string) ($profile['initials'] ?? $parts['initials']),
                    (string) ($profile['shortName'] ?? $parts['shortName']),
                    (string) ($profile['phone'] ?? ''),
                    max(1, min(120, (int) ($profile['age'] ?? 26))),
                    $sex,
                    (string) ($profile['bloodGroup'] ?? 'B+'),
                    (string) ($profile['emergencyContactName'] ?? ''),
                    (string) ($profile['emergencyContactPhone'] ?? ''),
                    $userId,
                ]);

                // Safely update email if valid and not taken by another account
                $newEmail = strtolower(trim((string) ($profile['email'] ?? '')));
                if ($newEmail !== '' && filter_var($newEmail, FILTER_VALIDATE_EMAIL)) {
                    $chk = $pdo->prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?) AND id != ? LIMIT 1');
                    $chk->execute([$newEmail, $userId]);
                    if (!$chk->fetchColumn()) {
                        $pdo->prepare('UPDATE users SET email = ? WHERE id = ?')->execute([$newEmail, $userId]);
                    }
                }
            }

            // Always persist user UI & clinical preferences independently of displayName
            $rawLang = $payload['language'] ?? 'en';
            $validLang = in_array($rawLang, ['en', 'bn'], true) ? $rawLang : 'en';
            $prefStmt = $pdo->prepare(
                'UPDATE users
                 SET weight_target_kg = ?, language = ?, sidebar_collapsed = ?,
                     active_thread_client_id = ?, is_synthetic_demo = ?
                 WHERE id = ?'
            );
            $prefStmt->execute([
                (float) ($payload['weightTargetKg'] ?? 66.0),
                $validLang,
                !empty($payload['sidebarCollapsed']) ? 1 : 0,
                isset($payload['activeThreadId']) && $payload['activeThreadId'] !== '' ? (string) $payload['activeThreadId'] : null,
                !empty($payload['isSyntheticDemo']) ? 1 : 0,
                $userId,
            ]);

            // 2. Settings
            if (is_array($payload['settings'] ?? null)) {
                $s = $payload['settings'];
                $stmt = $pdo->prepare(
                    'INSERT INTO user_settings (user_id, pii_redaction_enabled, dose_reminders, safety_alerts, wearable_connected, wearable_device_name, wearable_last_sync)
                     VALUES (?, ?, ?, ?, ?, ?, ?)
                     ON DUPLICATE KEY UPDATE
                       pii_redaction_enabled = VALUES(pii_redaction_enabled),
                       dose_reminders = VALUES(dose_reminders),
                       safety_alerts = VALUES(safety_alerts),
                       wearable_connected = VALUES(wearable_connected),
                       wearable_device_name = VALUES(wearable_device_name),
                       wearable_last_sync = VALUES(wearable_last_sync)'
                );
                $stmt->execute([
                    $userId,
                    !empty($s['piiRedactionEnabled']) ? 1 : 0,
                    !empty($s['doseReminders']) ? 1 : 0,
                    !empty($s['safetyAlerts']) ? 1 : 0,
                    !empty($s['wearableConnected']) ? 1 : 0,
                    (string) ($s['wearableDeviceName'] ?? 'PulseBand Series 4'),
                    (string) ($s['wearableLastSync'] ?? date('Y-m-d H:i')),
                ]);
            }

            // 3. Vitals series
            if (is_array($payload['vitalsSeries'] ?? null)) {
                $pdo->prepare('DELETE FROM vitals_series WHERE user_id = ?')->execute([$userId]);
                $stmt = $pdo->prepare(
                    'INSERT INTO vitals_series (user_id, reading_date, systolic, diastolic, hr, adherence, glucose, blood_count)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                     ON DUPLICATE KEY UPDATE
                       systolic = VALUES(systolic), diastolic = VALUES(diastolic), hr = VALUES(hr),
                       adherence = VALUES(adherence), glucose = VALUES(glucose), blood_count = VALUES(blood_count)'
                );
                foreach ($payload['vitalsSeries'] as $v) {
                    if (!is_array($v) || empty($v['date'])) continue;
                    $stmt->execute([
                        $userId,
                        substr((string) $v['date'], 0, 10),
                        (int) ($v['systolic'] ?? 120),
                        (int) ($v['diastolic'] ?? 80),
                        (int) ($v['hr'] ?? 72),
                        (int) ($v['adherence'] ?? 90),
                        (int) ($v['glucose'] ?? 95),
                        (int) ($v['bloodCount'] ?? 9456),
                    ]);
                }
            }

            // 4. Lab results
            if (is_array($payload['labResults'] ?? null)) {
                $pdo->prepare('DELETE FROM lab_results WHERE user_id = ?')->execute([$userId]);
                $stmt = $pdo->prepare(
                    'INSERT INTO lab_results (user_id, client_id, test_name, test_date, result_value, unit, status, status_label, sort_order)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
                );
                foreach ($payload['labResults'] as $idx => $l) {
                    if (!is_array($l)) continue;
                    $rawStatus = $l['status'] ?? 'normal';
                    $status = in_array($rawStatus, ['normal', 'high', 'low'], true) ? $rawStatus : 'normal';
                    $stmt->execute([
                        $userId,
                        (string) ($l['id'] ?? ('lab-' . ($idx + 1))),
                        (string) ($l['testName'] ?? 'Lab Test'),
                        (string) ($l['date'] ?? date('d M Y')),
                        (string) ($l['result'] ?? '0'),
                        (string) ($l['unit'] ?? ''),
                        $status,
                        (string) ($l['statusLabel'] ?? 'Within range'),
                        $idx + 1,
                    ]);
                }
            }

            // 5. Weight history
            if (is_array($payload['weightHistory'] ?? null)) {
                $pdo->prepare('DELETE FROM weight_history WHERE user_id = ?')->execute([$userId]);
                $stmt = $pdo->prepare(
                    'INSERT INTO weight_history (user_id, recorded_date, weight_kg) VALUES (?, ?, ?)
                     ON DUPLICATE KEY UPDATE weight_kg = VALUES(weight_kg)'
                );
                foreach ($payload['weightHistory'] as $w) {
                    if (!is_array($w) || empty($w['date'])) continue;
                    $stmt->execute([$userId, substr((string) $w['date'], 0, 10), (float) ($w['kg'] ?? 70.0)]);
                }
            }

            // 6. Consultation (supports clearing when set to null)
            if (array_key_exists('consultation', $payload)) {
                $pdo->prepare('DELETE FROM consultations WHERE user_id = ?')->execute([$userId]);
                if (is_array($payload['consultation'])) {
                    $c = $payload['consultation'];
                    $stmt = $pdo->prepare(
                        'INSERT INTO consultations (user_id, doctor_name, specialty, mode, scheduled_iso, days_left, hours_left, mins_left)
                         VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
                    );
                    $stmt->execute([
                        $userId,
                        (string) ($c['doctorName'] ?? 'Dr. Emily Watson'),
                        (string) ($c['specialty'] ?? 'Cardiologist'),
                        (string) ($c['mode'] ?? 'Video Consultation'),
                        (string) ($c['scheduledIso'] ?? '2026-12-07T21:16:00'),
                        (int) ($c['days'] ?? 2),
                        (int) ($c['hours'] ?? 14),
                        (int) ($c['mins'] ?? 36),
                    ]);
                }
            }

            // 7. Medications
            if (is_array($payload['medications'] ?? null)) {
                $pdo->prepare('DELETE FROM medications WHERE user_id = ?')->execute([$userId]);
                $stmt = $pdo->prepare(
                    'INSERT INTO medications (user_id, client_id, name, dosage, frequency, next_dose, active, patient_confirmed, adherence_pct, taken_today, last_updated, label_warnings, questions_json, sort_order)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
                );
                foreach ($payload['medications'] as $idx => $m) {
                    if (!is_array($m)) continue;
                    $stmt->execute([
                        $userId,
                        (string) ($m['id'] ?? ('med-' . ($idx + 1))),
                        (string) ($m['name'] ?? 'Medication'),
                        (string) ($m['dosage'] ?? ''),
                        (string) ($m['frequency'] ?? ''),
                        (string) ($m['nextDose'] ?? ''),
                        !empty($m['active']) ? 1 : 0,
                        !empty($m['patientConfirmed']) ? 1 : 0,
                        max(0, min(100, (int) ($m['adherencePct'] ?? 90))),
                        !empty($m['takenToday']) ? 1 : 0,
                        (string) ($m['lastUpdated'] ?? date('Y-m-d H:i')),
                        (string) ($m['labelWarnings'] ?? ''),
                        json_encode(is_array($m['questions'] ?? null) ? $m['questions'] : [], JSON_UNESCAPED_UNICODE),
                        $idx + 1,
                    ]);
                }
            }

            // 8. Health records
            if (is_array($payload['records'] ?? null)) {
                $pdo->prepare('DELETE FROM health_records WHERE user_id = ?')->execute([$userId]);
                $stmt = $pdo->prepare(
                    'INSERT INTO health_records (user_id, client_id, record_date, title, category, source, details, flagged, confirmed, sort_order)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
                );
                foreach ($payload['records'] as $idx => $r) {
                    if (!is_array($r)) continue;
                    $stmt->execute([
                        $userId,
                        (string) ($r['id'] ?? ('rec-' . ($idx + 1))),
                        (string) ($r['date'] ?? date('Y-m-d H:i')),
                        (string) ($r['title'] ?? ''),
                        (string) ($r['category'] ?? 'lab'),
                        (string) ($r['source'] ?? 'patient'),
                        (string) ($r['details'] ?? ''),
                        !empty($r['flagged']) ? 1 : 0,
                        !empty($r['confirmed']) ? 1 : 0,
                        $idx + 1,
                    ]);
                }
            }

            // 9. Notifications
            if (is_array($payload['notifications'] ?? null)) {
                $pdo->prepare('DELETE FROM notifications WHERE user_id = ?')->execute([$userId]);
                $stmt = $pdo->prepare(
                    'INSERT INTO notifications (user_id, client_id, title, body, timestamp_label, severity, is_read, sort_order)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
                );
                foreach ($payload['notifications'] as $idx => $n) {
                    if (!is_array($n)) continue;
                    $rawSev = $n['severity'] ?? 'info';
                    $sev = in_array($rawSev, ['info', 'warning', 'danger', 'success'], true) ? $rawSev : 'info';
                    $stmt->execute([
                        $userId,
                        (string) ($n['id'] ?? ('notif-' . ($idx + 1))),
                        (string) ($n['title'] ?? ''),
                        (string) ($n['body'] ?? ''),
                        (string) ($n['timestamp'] ?? 'Just now'),
                        $sev,
                        !empty($n['read']) ? 1 : 0,
                        $idx + 1,
                    ]);
                }
            }

            // 10. Emergency alert
            if (array_key_exists('emergencyAlert', $payload)) {
                $pdo->prepare('DELETE FROM emergency_alerts WHERE user_id = ?')->execute([$userId]);
                if (is_array($payload['emergencyAlert']) && !empty($payload['emergencyAlert']['title'])) {
                    $stmt = $pdo->prepare(
                        'INSERT INTO emergency_alerts (user_id, title, body, is_active) VALUES (?, ?, ?, 1)'
                    );
                    $stmt->execute([
                        $userId,
                        (string) $payload['emergencyAlert']['title'],
                        (string) ($payload['emergencyAlert']['body'] ?? ''),
                    ]);
                }
            }

            // 11. Chat threads & messages are managed authoritatively by backend/api/chat.php
            // (Skip overwriting chat_threads on generic state sync to prevent stale tab clobbering.)

            // 12. Digital twin
            if (is_array($payload['digitalTwin'] ?? null)) {
                $dt = $payload['digitalTwin'];
                $rawDtSex = $dt['sex'] ?? 'male';
                $sex = in_array($rawDtSex, ['male', 'female', 'other'], true) ? $rawDtSex : 'male';
                $stmt = $pdo->prepare(
                    'INSERT INTO digital_twin_profiles (user_id, age, sex, systolic_bp, total_chol, hdl_chol, smoker, diabetes, adherence_pct, walking_minutes, smoking_cessation, target_systolic_bp)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                     ON DUPLICATE KEY UPDATE
                       age = VALUES(age), sex = VALUES(sex), systolic_bp = VALUES(systolic_bp),
                       total_chol = VALUES(total_chol), hdl_chol = VALUES(hdl_chol),
                       smoker = VALUES(smoker), diabetes = VALUES(diabetes),
                       adherence_pct = VALUES(adherence_pct), walking_minutes = VALUES(walking_minutes),
                       smoking_cessation = VALUES(smoking_cessation), target_systolic_bp = VALUES(target_systolic_bp)'
                );
                $stmt->execute([
                    $userId,
                    max(1, min(120, (int) ($dt['age'] ?? 26))),
                    $sex,
                    (int) ($dt['systolicBp'] ?? 132),
                    (int) ($dt['totalChol'] ?? 178),
                    (int) ($dt['hdlChol'] ?? 52),
                    !empty($dt['smoker']) ? 1 : 0,
                    !empty($dt['diabetes']) ? 1 : 0,
                    max(0, min(100, (int) ($dt['adherencePct'] ?? 92))),
                    max(0, (int) ($dt['walkingMinutes'] ?? 25)),
                    !empty($dt['smokingCessation']) ? 1 : 0,
                    (int) ($dt['targetSystolicBp'] ?? 124),
                ]);
            }

            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }
    }
}
