<?php
declare(strict_types=1);

/**
 * CareSync AI - Seeds clinical data for new users or restores synthetic demo data.
 */
class SeedService
{
    /**
     * Initializes a brand-new user account with clean settings and baseline digital twin profile (no dummy clinical records).
     */
    public static function initializeNewUser(PDO $pdo, int $userId, int $age = 26, string $sex = 'male'): void
    {
        $validSex = in_array($sex, ['male', 'female', 'other'], true) ? $sex : 'male';

        $stmt = $pdo->prepare(
            'INSERT INTO user_settings (user_id, pii_redaction_enabled, dose_reminders, safety_alerts, wearable_connected, wearable_device_name, wearable_last_sync)
             VALUES (?, 1, 1, 1, 0, ?, ?)'
        );
        $stmt->execute([$userId, 'Not connected', 'Never']);

        $stmt = $pdo->prepare(
            'INSERT INTO digital_twin_profiles (user_id, age, sex, systolic_bp, total_chol, hdl_chol, smoker, diabetes, adherence_pct, walking_minutes, smoking_cessation, target_systolic_bp)
             VALUES (?, ?, ?, 120, 180, 55, 0, 0, 100, 30, 0, 120)'
        );
        $stmt->execute([$userId, $age, $validSex]);
    }

    public static function seedUserClinicalData(PDO $pdo, int $userId, int $age = 26, string $sex = 'male'): void
    {
        // Clear existing clinical rows for this user (used during reset)
        $tables = [
            'user_settings',
            'vitals_series',
            'lab_results',
            'weight_history',
            'consultations',
            'medications',
            'health_records',
            'notifications',
            'chat_threads',
            'digital_twin_profiles',
            'prescription_scans',
            'emergency_alerts',
        ];
        foreach ($tables as $tbl) {
            $stmt = $pdo->prepare("DELETE FROM `{$tbl}` WHERE user_id = ?");
            $stmt->execute([$userId]);
        }

        // Settings
        $stmt = $pdo->prepare(
            'INSERT INTO user_settings (user_id, pii_redaction_enabled, dose_reminders, safety_alerts, wearable_connected, wearable_device_name, wearable_last_sync)
             VALUES (?, 1, 1, 1, 1, ?, ?)'
        );
        $stmt->execute([$userId, 'PulseBand Series 4 (Synthetic Demo)', '2026-12-05 08:15']);

        // Vitals series
        $vitals = [
            ['2026-11-06', 138, 88, 76, 82, 99, 9850],
            ['2026-11-09', 136, 86, 75, 85, 97, 9780],
            ['2026-11-12', 135, 86, 74, 86, 96, 9720],
            ['2026-11-15', 137, 87, 77, 84, 98, 9690],
            ['2026-11-18', 134, 85, 73, 88, 94, 9620],
            ['2026-11-21', 133, 84, 74, 90, 95, 9580],
            ['2026-11-24', 134, 85, 72, 89, 93, 9540],
            ['2026-11-27', 131, 83, 73, 91, 92, 9510],
            ['2026-11-30', 132, 84, 71, 92, 94, 9490],
            ['2026-12-02', 130, 82, 72, 93, 93, 9470],
            ['2026-12-04', 132, 84, 73, 92, 96, 9460],
            ['2026-12-05', 129, 82, 72, 94, 95, 9456],
        ];
        $stmt = $pdo->prepare(
            'INSERT INTO vitals_series (user_id, reading_date, systolic, diastolic, hr, adherence, glucose, blood_count)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        );
        foreach ($vitals as $v) {
            $stmt->execute([$userId, ...$v]);
        }

        // Lab results
        $labs = [
            ['lab-1', 'Hemoglobin', '28 Nov 2026', '14.5', 'g/dL', 'normal', 'Within range', 1],
            ['lab-2', 'Fasting Blood Glucose', '26 Nov 2026', '110', 'mg/dL', 'high', 'Above target', 2],
            ['lab-3', 'Total Cholesterol', '24 Nov 2026', '178', 'mg/dL', 'normal', 'Within range', 3],
            ['lab-4', 'White Blood Cell', '20 Nov 2026', '3.2', 'K/uL', 'low', 'Below range', 4],
        ];
        $stmt = $pdo->prepare(
            'INSERT INTO lab_results (user_id, client_id, test_name, test_date, result_value, unit, status, status_label, sort_order)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        foreach ($labs as $l) {
            $stmt->execute([$userId, ...$l]);
        }

        // Weight history
        $weights = [
            ['2026-11-07', 70.20],
            ['2026-11-14', 69.80],
            ['2026-11-21', 69.30],
            ['2026-11-28', 68.90],
            ['2026-12-05', 68.40],
        ];
        $stmt = $pdo->prepare(
            'INSERT INTO weight_history (user_id, recorded_date, weight_kg) VALUES (?, ?, ?)'
        );
        foreach ($weights as $w) {
            $stmt->execute([$userId, $w[0], $w[1]]);
        }

        // Consultation
        $stmt = $pdo->prepare(
            'INSERT INTO consultations (user_id, doctor_name, specialty, mode, scheduled_iso, days_left, hours_left, mins_left)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute([$userId, 'Dr. Emily Watson', 'Cardiologist', 'Video Consultation', '2026-12-07T21:16:00', 2, 14, 36]);

        // Medications
        $meds = [
            [
                'med-1', 'Lisinopril', '10 mg', 'Once daily (08:00 AM)', 'Today · 08:00 PM reminder check',
                1, 1, 94, 0, '2026-12-05 08:00',
                'Monitor for dry cough, dizziness when standing quickly, or elevated serum potassium. Avoid potassium supplements unless prescribed.',
                json_encode([
                    'Should I log seated morning and evening blood pressure readings before my next checkup?',
                    'Are any over-the-counter NSAID pain relievers safe alongside Lisinopril?',
                ], JSON_UNESCAPED_UNICODE),
                1,
            ],
            [
                'med-2', 'Metformin ER', '500 mg', 'Once daily with evening meal', 'Today · 08:30 PM',
                1, 1, 91, 0, '2026-12-04 20:40',
                'Take with food to minimize stomach upset. Report unusual muscle pain, severe fatigue, or persistent nausea.',
                json_encode([
                    'When is my next routine HbA1c and kidney function (eGFR) test scheduled?',
                ], JSON_UNESCAPED_UNICODE),
                2,
            ],
            [
                'med-3', 'Atorvastatin', '20 mg', 'Once daily at bedtime', 'Tonight · 10:00 PM',
                1, 1, 89, 0, '2026-12-04 22:05',
                'Avoid large quantities of grapefruit juice. Report unexplained muscle tenderness or weakness.',
                json_encode([
                    'Do my latest LDL cholesterol levels meet my current cardiovascular prevention goal?',
                ], JSON_UNESCAPED_UNICODE),
                3,
            ],
        ];
        $stmt = $pdo->prepare(
            'INSERT INTO medications (user_id, client_id, name, dosage, frequency, next_dose, active, patient_confirmed, adherence_pct, taken_today, last_updated, label_warnings, questions_json, sort_order)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        foreach ($meds as $m) {
            $stmt->execute([$userId, ...$m]);
        }

        // Health records
        $records = [
            ['rec-1', '2026-12-05 08:15', 'Morning blood pressure reading: 129/82 mmHg', 'lab', 'wearable', 'Resting cuff reading taken after 5 minutes seated. Heart rate 72 bpm.', 0, 1, 1],
            ['rec-2', '2026-12-03 19:20', 'Mild evening ankle swelling noted', 'symptom', 'patient', 'Mild bilateral puffiness after standing 4 hours; resolved after elevating legs.', 0, 1, 2],
            ['rec-3', '2026-11-28 11:10', 'Lipid & HbA1c lab panel summary', 'lab', 'scanned', 'HbA1c: 6.6% · LDL Cholesterol: 96 mg/dL · HDL: 52 mg/dL · Total Cholesterol: 178 mg/dL.', 0, 1, 3],
            ['rec-4', '2026-11-22 14:30', 'Lisinopril timing standardized to morning', 'medication', 'patient', 'Updated daily routine to 08:00 AM with breakfast to improve consistency.', 0, 1, 4],
            ['rec-5', '2026-11-19 16:05', 'AI summary: Evening meal timing may reduce GI discomfort with Metformin', 'ai', 'ai_unconfirmed', 'Derived from chat discussion on Nov 19. Pending patient confirmation before treating as confirmed preference.', 0, 0, 5],
        ];
        $stmt = $pdo->prepare(
            'INSERT INTO health_records (user_id, client_id, record_date, title, category, source, details, flagged, confirmed, sort_order)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        foreach ($records as $r) {
            $stmt->execute([$userId, ...$r]);
        }

        // Notifications
        $notifs = [
            ['notif-1', 'Evening dose window approaching', 'Metformin ER 500 mg is scheduled around 08:30 PM with food.', 'Today · 06:30 PM', 'info', 0, 1],
            ['notif-2', 'Unconfirmed AI health insight', '1 chat-derived note in Health Records awaits your review and confirmation.', 'Yesterday', 'warning', 0, 2],
        ];
        $stmt = $pdo->prepare(
            'INSERT INTO notifications (user_id, client_id, title, body, timestamp_label, severity, is_read, sort_order)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        );
        foreach ($notifs as $n) {
            $stmt->execute([$userId, ...$n]);
        }

        // Digital twin (chat threads intentionally start empty — created dynamically via Groq AI Chat)
        $stmt = $pdo->prepare(
            'INSERT INTO digital_twin_profiles (user_id, age, sex, systolic_bp, total_chol, hdl_chol, smoker, diabetes, adherence_pct, walking_minutes, smoking_cessation, target_systolic_bp)
             VALUES (?, ?, ?, 132, 178, 52, 0, 1, 92, 25, 0, 124)'
        );
        $stmt->execute([$userId, $age, in_array($sex, ['male', 'female', 'other'], true) ? $sex : 'male']);

        // Update user's active thread and target weight
        $stmt = $pdo->prepare('UPDATE users SET active_thread_client_id = NULL, weight_target_kg = 66.00 WHERE id = ?');
        $stmt->execute([$userId]);
    }
}
