-- ============================================================================
-- CareSync AI - Relational MySQL Database Schema & Realistic Demo Seed Data
-- Engine: InnoDB | Charset: utf8mb4 | PHP 8.2+ / MySQL 8.0+ / MariaDB 10.4+
-- ============================================================================

CREATE DATABASE IF NOT EXISTS `caresync_ai`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `caresync_ai`;

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS `emergency_alerts`;
DROP TABLE IF EXISTS `prescription_scans`;
DROP TABLE IF EXISTS `digital_twin_profiles`;
DROP TABLE IF EXISTS `chat_messages`;
DROP TABLE IF EXISTS `chat_threads`;
DROP TABLE IF EXISTS `notifications`;
DROP TABLE IF EXISTS `health_records`;
DROP TABLE IF EXISTS `medications`;
DROP TABLE IF EXISTS `consultations`;
DROP TABLE IF EXISTS `weight_history`;
DROP TABLE IF EXISTS `lab_results`;
DROP TABLE IF EXISTS `vitals_series`;
DROP TABLE IF EXISTS `user_settings`;
DROP TABLE IF EXISTS `users`;

CREATE TABLE `users` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `display_name` VARCHAR(120) NOT NULL,
  `initials` VARCHAR(8) NOT NULL DEFAULT 'M',
  `short_name` VARCHAR(60) NOT NULL,
  `email` VARCHAR(190) NOT NULL,
  `phone` VARCHAR(40) NOT NULL DEFAULT '',
  `password_hash` VARCHAR(255) NOT NULL,
  `age` TINYINT UNSIGNED NOT NULL DEFAULT 26,
  `sex` ENUM('male', 'female', 'other') NOT NULL DEFAULT 'male',
  `blood_group` VARCHAR(10) NOT NULL DEFAULT 'B+',
  `emergency_contact_name` VARCHAR(120) NOT NULL DEFAULT '',
  `emergency_contact_phone` VARCHAR(40) NOT NULL DEFAULT '',
  `weight_target_kg` DECIMAL(5,2) NOT NULL DEFAULT 66.00,
  `language` VARCHAR(8) NOT NULL DEFAULT 'en',
  `sidebar_collapsed` TINYINT(1) NOT NULL DEFAULT 0,
  `active_thread_client_id` VARCHAR(64) DEFAULT NULL,
  `is_synthetic_demo` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_email` (`email`),
  KEY `idx_users_phone` (`phone`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `user_settings` (
  `user_id` INT UNSIGNED NOT NULL,
  `pii_redaction_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `dose_reminders` TINYINT(1) NOT NULL DEFAULT 1,
  `safety_alerts` TINYINT(1) NOT NULL DEFAULT 1,
  `wearable_connected` TINYINT(1) NOT NULL DEFAULT 1,
  `wearable_device_name` VARCHAR(160) NOT NULL DEFAULT 'PulseBand Series 4',
  `wearable_last_sync` VARCHAR(40) NOT NULL DEFAULT '2026-12-05 08:15',
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`),
  CONSTRAINT `fk_user_settings_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `vitals_series` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `reading_date` DATE NOT NULL,
  `systolic` SMALLINT UNSIGNED NOT NULL,
  `diastolic` SMALLINT UNSIGNED NOT NULL,
  `hr` SMALLINT UNSIGNED NOT NULL,
  `adherence` TINYINT UNSIGNED NOT NULL DEFAULT 90,
  `glucose` SMALLINT UNSIGNED NOT NULL DEFAULT 95,
  `blood_count` INT UNSIGNED NOT NULL DEFAULT 9456,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_vitals_user_date` (`user_id`, `reading_date`),
  KEY `idx_vitals_user_date` (`user_id`, `reading_date`),
  CONSTRAINT `fk_vitals_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `lab_results` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `client_id` VARCHAR(64) NOT NULL,
  `test_name` VARCHAR(160) NOT NULL,
  `test_date` VARCHAR(40) NOT NULL,
  `result_value` VARCHAR(40) NOT NULL,
  `unit` VARCHAR(40) NOT NULL DEFAULT '',
  `status` ENUM('normal', 'high', 'low') NOT NULL DEFAULT 'normal',
  `status_label` VARCHAR(80) NOT NULL DEFAULT 'Within range',
  `sort_order` INT UNSIGNED NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_lab_results_user` (`user_id`),
  CONSTRAINT `fk_lab_results_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `weight_history` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `recorded_date` DATE NOT NULL,
  `weight_kg` DECIMAL(5,2) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_weight_user_date` (`user_id`, `recorded_date`),
  CONSTRAINT `fk_weight_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `consultations` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `doctor_name` VARCHAR(120) NOT NULL,
  `specialty` VARCHAR(120) NOT NULL,
  `mode` VARCHAR(80) NOT NULL DEFAULT 'Video Consultation',
  `scheduled_iso` VARCHAR(40) NOT NULL,
  `days_left` INT NOT NULL DEFAULT 2,
  `hours_left` INT NOT NULL DEFAULT 14,
  `mins_left` INT NOT NULL DEFAULT 36,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_consultations_user` (`user_id`),
  CONSTRAINT `fk_consultations_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `medications` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `client_id` VARCHAR(64) NOT NULL,
  `name` VARCHAR(160) NOT NULL,
  `dosage` VARCHAR(80) NOT NULL,
  `frequency` VARCHAR(160) NOT NULL,
  `next_dose` VARCHAR(160) NOT NULL DEFAULT '',
  `active` TINYINT(1) NOT NULL DEFAULT 1,
  `patient_confirmed` TINYINT(1) NOT NULL DEFAULT 1,
  `adherence_pct` TINYINT UNSIGNED NOT NULL DEFAULT 90,
  `taken_today` TINYINT(1) NOT NULL DEFAULT 0,
  `last_updated` VARCHAR(40) NOT NULL DEFAULT '',
  `label_warnings` TEXT DEFAULT NULL,
  `questions_json` LONGTEXT DEFAULT NULL,
  `sort_order` INT UNSIGNED NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_medications_user` (`user_id`),
  CONSTRAINT `fk_medications_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `health_records` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `client_id` VARCHAR(64) NOT NULL,
  `record_date` VARCHAR(40) NOT NULL,
  `title` VARCHAR(255) NOT NULL,
  `category` VARCHAR(40) NOT NULL DEFAULT 'lab',
  `source` VARCHAR(40) NOT NULL DEFAULT 'patient',
  `details` TEXT DEFAULT NULL,
  `flagged` TINYINT(1) NOT NULL DEFAULT 0,
  `confirmed` TINYINT(1) NOT NULL DEFAULT 1,
  `sort_order` INT UNSIGNED NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_records_user` (`user_id`),
  CONSTRAINT `fk_records_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `notifications` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `client_id` VARCHAR(64) NOT NULL,
  `title` VARCHAR(200) NOT NULL,
  `body` TEXT NOT NULL,
  `timestamp_label` VARCHAR(60) NOT NULL DEFAULT 'Just now',
  `severity` ENUM('info', 'warning', 'danger', 'success') NOT NULL DEFAULT 'info',
  `is_read` TINYINT(1) NOT NULL DEFAULT 0,
  `sort_order` INT UNSIGNED NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_notifications_user` (`user_id`),
  CONSTRAINT `fk_notifications_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `chat_threads` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `client_id` VARCHAR(64) NOT NULL,
  `session_key` VARCHAR(64) NOT NULL,
  `title` VARCHAR(200) NOT NULL,
  `updated_at_label` VARCHAR(60) NOT NULL DEFAULT 'Today',
  `sort_order` INT UNSIGNED NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_chat_threads_session_key` (`session_key`),
  KEY `idx_chat_threads_user` (`user_id`),
  CONSTRAINT `fk_chat_threads_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `chat_messages` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `thread_id` INT UNSIGNED NOT NULL,
  `client_id` VARCHAR(64) NOT NULL,
  `role` ENUM('user', 'assistant', 'system') NOT NULL,
  `message_text` LONGTEXT NOT NULL,
  `timestamp_label` VARCHAR(40) NOT NULL DEFAULT '',
  `context_referenced_json` LONGTEXT DEFAULT NULL,
  `safety_warning` TEXT DEFAULT NULL,
  `questions_for_clinician_json` LONGTEXT DEFAULT NULL,
  `citations_json` LONGTEXT DEFAULT NULL,
  `privacy_audit_json` LONGTEXT DEFAULT NULL,
  `sort_order` INT UNSIGNED NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_chat_messages_thread` (`thread_id`),
  CONSTRAINT `fk_chat_messages_thread`
    FOREIGN KEY (`thread_id`) REFERENCES `chat_threads` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `digital_twin_profiles` (
  `user_id` INT UNSIGNED NOT NULL,
  `age` TINYINT UNSIGNED NOT NULL DEFAULT 26,
  `sex` ENUM('male', 'female', 'other') NOT NULL DEFAULT 'male',
  `systolic_bp` SMALLINT UNSIGNED NOT NULL DEFAULT 132,
  `total_chol` SMALLINT UNSIGNED NOT NULL DEFAULT 178,
  `hdl_chol` SMALLINT UNSIGNED NOT NULL DEFAULT 52,
  `smoker` TINYINT(1) NOT NULL DEFAULT 0,
  `diabetes` TINYINT(1) NOT NULL DEFAULT 1,
  `adherence_pct` TINYINT UNSIGNED NOT NULL DEFAULT 92,
  `walking_minutes` SMALLINT UNSIGNED NOT NULL DEFAULT 25,
  `smoking_cessation` TINYINT(1) NOT NULL DEFAULT 0,
  `target_systolic_bp` SMALLINT UNSIGNED NOT NULL DEFAULT 124,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`),
  CONSTRAINT `fk_digital_twin_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `prescription_scans` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `file_name` VARCHAR(255) NOT NULL,
  `ocr_status` ENUM('pending', 'processed', 'imported') NOT NULL DEFAULT 'processed',
  `extracted_json` LONGTEXT DEFAULT NULL,
  `imported_to_meds` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_scans_user` (`user_id`),
  CONSTRAINT `fk_scans_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `emergency_alerts` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `title` VARCHAR(200) NOT NULL,
  `body` TEXT NOT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_emergency_user` (`user_id`),
  CONSTRAINT `fk_emergency_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- REALISTIC DATABASE DEMO ACCOUNTS (All passwords: "123456" bcrypt-hashed)
-- 1. mohatamimhauq7@gmail.com  (Mohatamim - Hypertension & Glucose Tracking)
-- 2. ayesha.rahman@caresync.ai (Ayesha Rahman - Thyroid & Wellness Tracking)
-- 3. rafiq.hasan@caresync.ai   (Rafiq Hasan - Cardiovascular Prevention)
-- ============================================================================

INSERT INTO `users` (
  `id`, `display_name`, `initials`, `short_name`, `email`, `phone`, `password_hash`,
  `age`, `sex`, `blood_group`, `emergency_contact_name`, `emergency_contact_phone`,
  `weight_target_kg`, `language`, `sidebar_collapsed`, `active_thread_client_id`, `is_synthetic_demo`
) VALUES
(
  1, 'Mohatamim', 'M', 'Mohatamim', 'mohatamimhauq7@gmail.com', '01518749114',
  '$2y$10$.jnoUlVDZ71SBHz8S4IHMeO3i4gW4C5ffZGD/2qGHKXIXJQHHO5a2',
  26, 'male', 'B+', 'Tanvir Haque', '01711223344',
  66.00, 'en', 0, NULL, 0
),
(
  2, 'Ayesha Rahman', 'AR', 'Ayesha R.', 'ayesha.rahman@caresync.ai', '01712345678',
  '$2y$10$.jnoUlVDZ71SBHz8S4IHMeO3i4gW4C5ffZGD/2qGHKXIXJQHHO5a2',
  34, 'female', 'A+', 'Farhan Rahman', '01712345999',
  58.00, 'en', 0, NULL, 0
),
(
  3, 'Rafiq Hasan', 'RH', 'Rafiq H.', 'rafiq.hasan@caresync.ai', '01898765432',
  '$2y$10$.jnoUlVDZ71SBHz8S4IHMeO3i4gW4C5ffZGD/2qGHKXIXJQHHO5a2',
  48, 'male', 'O+', 'Nadia Hasan', '01898765000',
  74.00, 'en', 0, NULL, 0
);

-- User Settings
INSERT INTO `user_settings` (
  `user_id`, `pii_redaction_enabled`, `dose_reminders`, `safety_alerts`,
  `wearable_connected`, `wearable_device_name`, `wearable_last_sync`
) VALUES
(1, 1, 1, 1, 1, 'PulseBand Series 4', '2026-12-05 08:15'),
(2, 1, 1, 1, 1, 'Apple Watch Series 10', '2026-12-05 09:05'),
(3, 1, 1, 1, 1, 'Omron Evolv BP Cuff', '2026-12-05 07:45');

-- Vitals Series
INSERT INTO `vitals_series` (`user_id`, `reading_date`, `systolic`, `diastolic`, `hr`, `adherence`, `glucose`, `blood_count`) VALUES
-- User 1: Mohatamim
(1, '2026-11-06', 138, 88, 76, 82, 99, 9850),
(1, '2026-11-09', 136, 86, 75, 85, 97, 9780),
(1, '2026-11-12', 135, 86, 74, 86, 96, 9720),
(1, '2026-11-15', 137, 87, 77, 84, 98, 9690),
(1, '2026-11-18', 134, 85, 73, 88, 94, 9620),
(1, '2026-11-21', 133, 84, 74, 90, 95, 9580),
(1, '2026-11-24', 134, 85, 72, 89, 93, 9540),
(1, '2026-11-27', 131, 83, 73, 91, 92, 9510),
(1, '2026-11-30', 132, 84, 71, 92, 94, 9490),
(1, '2026-12-02', 130, 82, 72, 93, 93, 9470),
(1, '2026-12-04', 132, 84, 73, 92, 96, 9460),
(1, '2026-12-05', 129, 82, 72, 94, 95, 9456),
-- User 2: Ayesha Rahman
(2, '2026-11-14', 118, 76, 68, 94, 91, 7820),
(2, '2026-11-19', 116, 75, 67, 95, 89, 7790),
(2, '2026-11-24', 117, 74, 69, 96, 90, 7750),
(2, '2026-11-29', 115, 74, 66, 96, 88, 7710),
(2, '2026-12-03', 114, 73, 68, 97, 89, 7690),
(2, '2026-12-05', 115, 74, 67, 98, 88, 7680),
-- User 3: Rafiq Hasan
(3, '2026-11-12', 146, 92, 79, 80, 114, 8920),
(3, '2026-11-18', 143, 90, 77, 83, 112, 8890),
(3, '2026-11-24', 140, 88, 76, 86, 108, 8840),
(3, '2026-11-30', 138, 86, 75, 88, 106, 8810),
(3, '2026-12-03', 136, 85, 74, 90, 105, 8790),
(3, '2026-12-05', 134, 84, 73, 91, 104, 8760);

-- Lab Results
INSERT INTO `lab_results` (`user_id`, `client_id`, `test_name`, `test_date`, `result_value`, `unit`, `status`, `status_label`, `sort_order`) VALUES
-- User 1
(1, 'lab-1', 'Hemoglobin', '28 Nov 2026', '14.5', 'g/dL', 'normal', 'Within range', 1),
(1, 'lab-2', 'Fasting Blood Glucose', '26 Nov 2026', '110', 'mg/dL', 'high', 'Above target', 2),
(1, 'lab-3', 'Total Cholesterol', '24 Nov 2026', '178', 'mg/dL', 'normal', 'Within range', 3),
(1, 'lab-4', 'White Blood Cell', '20 Nov 2026', '3.2', 'K/uL', 'low', 'Below range', 4),
(1, 'lab-5', 'HbA1c', '28 Nov 2026', '6.6', '%', 'high', 'Monitor closely', 5),
(1, 'lab-6', 'Serum Creatinine', '28 Nov 2026', '0.94', 'mg/dL', 'normal', 'Within range', 6),
-- User 2
(2, 'lab-a1', 'TSH (Thyroid)', '01 Dec 2026', '2.1', 'mIU/L', 'normal', 'Within range', 1),
(2, 'lab-a2', 'Vitamin D (25-OH)', '01 Dec 2026', '24', 'ng/mL', 'low', 'Below range', 2),
(2, 'lab-a3', 'Ferritin', '25 Nov 2026', '54', 'ng/mL', 'normal', 'Within range', 3),
(2, 'lab-a4', 'Fasting Blood Glucose', '25 Nov 2026', '88', 'mg/dL', 'normal', 'Within range', 4),
-- User 3
(3, 'lab-r1', 'LDL Cholesterol', '02 Dec 2026', '138', 'mg/dL', 'high', 'Above target', 1),
(3, 'lab-r2', 'HDL Cholesterol', '02 Dec 2026', '44', 'mg/dL', 'normal', 'Within range', 2),
(3, 'lab-r3', 'Triglycerides', '02 Dec 2026', '165', 'mg/dL', 'high', 'Borderline high', 3),
(3, 'lab-r4', 'Potassium (Serum)', '02 Dec 2026', '4.3', 'mEq/L', 'normal', 'Within range', 4);

-- Weight History
INSERT INTO `weight_history` (`user_id`, `recorded_date`, `weight_kg`) VALUES
(1, '2026-11-07', 70.20),
(1, '2026-11-14', 69.80),
(1, '2026-11-21', 69.30),
(1, '2026-11-28', 68.90),
(1, '2026-12-05', 68.40),
(2, '2026-11-14', 60.40),
(2, '2026-11-21', 59.90),
(2, '2026-11-28', 59.50),
(2, '2026-12-05', 59.10),
(3, '2026-11-14', 79.60),
(3, '2026-11-21', 78.90),
(3, '2026-11-28', 78.20),
(3, '2026-12-05', 77.50);

-- Consultations
INSERT INTO `consultations` (`user_id`, `doctor_name`, `specialty`, `mode`, `scheduled_iso`, `days_left`, `hours_left`, `mins_left`) VALUES
(1, 'Dr. Emily Watson', 'Cardiologist', 'Video Consultation', '2026-12-07T21:16:00', 2, 14, 36),
(2, 'Dr. Sarah Lin', 'Endocrinologist', 'Video Consultation', '2026-12-09T11:00:00', 4, 5, 20),
(3, 'Dr. Marcus Vance', 'Internal Medicine', 'In-Clinic Visit', '2026-12-08T16:30:00', 3, 9, 15);

-- Medications
INSERT INTO `medications` (
  `user_id`, `client_id`, `name`, `dosage`, `frequency`, `next_dose`,
  `active`, `patient_confirmed`, `adherence_pct`, `taken_today`, `last_updated`,
  `label_warnings`, `questions_json`, `sort_order`
) VALUES
-- User 1
(
  1, 'med-1', 'Lisinopril', '10 mg', 'Once daily (08:00 AM)', 'Today · 08:00 PM reminder check',
  1, 1, 94, 0, '2026-12-05 08:00',
  'Monitor for dry cough, dizziness when standing quickly, or elevated serum potassium. Avoid potassium supplements unless prescribed.',
  '["Should I log seated morning and evening blood pressure readings before my next checkup?","Are any over-the-counter NSAID pain relievers safe alongside Lisinopril?"]',
  1
),
(
  1, 'med-2', 'Metformin ER', '500 mg', 'Once daily with evening meal', 'Today · 08:30 PM',
  1, 1, 91, 0, '2026-12-04 20:40',
  'Take with food to minimize stomach upset. Report unusual muscle pain, severe fatigue, or persistent nausea.',
  '["When is my next routine HbA1c and kidney function (eGFR) test scheduled?"]',
  2
),
(
  1, 'med-3', 'Atorvastatin', '20 mg', 'Once daily at bedtime', 'Tonight · 10:00 PM',
  1, 1, 89, 0, '2026-12-04 22:05',
  'Avoid large quantities of grapefruit juice. Report unexplained muscle tenderness or weakness.',
  '["Do my latest LDL cholesterol levels meet my current cardiovascular prevention goal?"]',
  3
),
(
  1, 'med-4', 'Vitamin D3', '2000 IU', 'Once daily with lunch', 'Tomorrow · 01:00 PM',
  1, 1, 96, 1, '2026-12-05 13:10',
  'Take with a meal containing healthy fats for optimal absorption.',
  '["Should I recheck 25-OH Vitamin D after 12 weeks?"]',
  4
),
-- User 2
(
  2, 'med-a1', 'Levothyroxine', '50 mcg', 'Once daily (07:00 AM fasting)', 'Tomorrow · 07:00 AM',
  1, 1, 98, 1, '2026-12-05 07:05',
  'Take on an empty stomach 30-60 minutes before breakfast. Separate from calcium or iron supplements by at least 4 hours.',
  '["Is my TSH target still 0.5-2.5 mIU/L at my next follow-up?"]',
  1
),
(
  2, 'med-a2', 'Vitamin D3', '2000 IU', 'Once daily with breakfast', 'Tomorrow · 08:30 AM',
  1, 1, 95, 1, '2026-12-05 08:35',
  'Take consistently with a meal.',
  '["Should we continue 2000 IU daily through winter?"]',
  2
),
-- User 3
(
  3, 'med-r1', 'Amlodipine', '5 mg', 'Once daily (08:00 AM)', 'Tomorrow · 08:00 AM',
  1, 1, 92, 1, '2026-12-05 08:02',
  'Watch for mild ankle swelling or flushing. Rise slowly from seated positions.',
  '["Is 134/84 mmHg close enough to my clinic blood pressure target?"]',
  1
),
(
  3, 'med-r2', 'Rosuvastatin', '10 mg', 'Once daily at bedtime', 'Tonight · 10:00 PM',
  1, 1, 90, 0, '2026-12-04 22:15',
  'Report unexplained muscle aches or dark urine promptly.',
  '["Will we recheck my lipid panel in 8 weeks?"]',
  2
);

-- Health Records
INSERT INTO `health_records` (
  `user_id`, `client_id`, `record_date`, `title`, `category`, `source`, `details`, `flagged`, `confirmed`, `sort_order`
) VALUES
-- User 1
(1, 'rec-1', '2026-12-05 08:15', 'Morning blood pressure reading: 129/82 mmHg', 'lab', 'wearable', 'Resting cuff reading taken after 5 minutes seated. Heart rate 72 bpm.', 0, 1, 1),
(1, 'rec-2', '2026-12-03 19:20', 'Mild evening ankle swelling noted', 'symptom', 'patient', 'Mild bilateral puffiness after standing 4 hours; resolved after elevating legs.', 0, 1, 2),
(1, 'rec-3', '2026-11-28 11:10', 'Lipid & HbA1c lab panel summary', 'lab', 'scanned', 'HbA1c: 6.6% · LDL Cholesterol: 96 mg/dL · HDL: 52 mg/dL · Total Cholesterol: 178 mg/dL.', 0, 1, 3),
(1, 'rec-4', '2026-11-22 14:30', 'Lisinopril timing standardized to morning', 'medication', 'patient', 'Updated daily routine to 08:00 AM with breakfast to improve consistency.', 0, 1, 4),
(1, 'rec-5', '2026-11-19 16:05', 'AI summary: Evening meal timing may reduce GI discomfort with Metformin', 'ai', 'ai_unconfirmed', 'Derived from chat discussion on Nov 19. Pending patient confirmation before treating as confirmed preference.', 0, 0, 5),
(1, 'rec-6', '2026-11-14 09:45', 'Cardiology follow-up notes imported', 'lab', 'scanned', 'Dr. Emily Watson recommended 14-day home BP log and 25+ min daily brisk walking.', 0, 1, 6),
-- User 2
(2, 'rec-a1', '2026-12-05 09:00', 'Morning resting vitals synced: 115/74 mmHg', 'lab', 'wearable', 'Heart rate 67 bpm, sleep duration 7h 40m.', 0, 1, 1),
(2, 'rec-a2', '2026-12-01 10:30', 'Thyroid & Vitamin D lab report uploaded', 'lab', 'scanned', 'TSH 2.1 mIU/L (normal); Vitamin D 24 ng/mL (slightly low).', 0, 1, 2),
(2, 'rec-a3', '2026-11-26 18:15', 'Mild afternoon fatigue logged', 'symptom', 'patient', 'Energy improved after consistent morning hydration and walking.', 0, 1, 3),
-- User 3
(3, 'rec-r1', '2026-12-05 07:45', 'Omron BP cuff reading: 134/84 mmHg', 'lab', 'wearable', 'Steady improvement from 146/92 mmHg last month.', 0, 1, 1),
(3, 'rec-r2', '2026-12-02 12:20', 'Lipid panel results reviewed', 'lab', 'scanned', 'LDL 138 mg/dL, Triglycerides 165 mg/dL — continuing Rosuvastatin 10 mg.', 1, 1, 2);

-- Notifications
INSERT INTO `notifications` (
  `user_id`, `client_id`, `title`, `body`, `timestamp_label`, `severity`, `is_read`, `sort_order`
) VALUES
(1, 'notif-1', 'Evening dose window approaching', 'Metformin ER 500 mg is scheduled around 08:30 PM with food.', 'Today · 06:30 PM', 'info', 0, 1),
(1, 'notif-2', 'Unconfirmed AI health insight', '1 chat-derived note in Health Records awaits your review and confirmation.', 'Yesterday', 'warning', 0, 2),
(1, 'notif-3', 'Upcoming video consultation', 'Dr. Emily Watson (Cardiologist) is scheduled in 2 days.', '2 days ago', 'info', 1, 3),
(2, 'notif-a1', 'Vitamin D follow-up reminder', 'Your recent 25-OH Vitamin D was 24 ng/mL. Discuss dosing with Dr. Sarah Lin.', 'Today · 09:30 AM', 'warning', 0, 1),
(3, 'notif-r1', 'Evening statin reminder', 'Rosuvastatin 10 mg is scheduled at 10:00 PM tonight.', 'Today · 07:00 PM', 'info', 0, 1);

-- Chat Threads & Messages intentionally start empty (created dynamically via Groq AI Chat sessions)

-- Digital Twin Profiles
INSERT INTO `digital_twin_profiles` (
  `user_id`, `age`, `sex`, `systolic_bp`, `total_chol`, `hdl_chol`,
  `smoker`, `diabetes`, `adherence_pct`, `walking_minutes`, `smoking_cessation`, `target_systolic_bp`
) VALUES
(1, 26, 'male', 132, 178, 52, 0, 1, 92, 25, 0, 124),
(2, 34, 'female', 115, 168, 62, 0, 0, 97, 35, 0, 115),
(3, 48, 'male', 134, 212, 44, 0, 0, 91, 20, 0, 124);

-- Prescription Scans Audit History
INSERT INTO `prescription_scans` (`user_id`, `file_name`, `ocr_status`, `extracted_json`, `imported_to_meds`) VALUES
(1, 'cardiology-rx-nov2026.jpg', 'imported', '[{"name":"Lisinopril","dosage":"10 mg","frequency":"Once daily (08:00 AM)"}]', 1),
(2, 'endocrinology-rx-dec2026.png', 'imported', '[{"name":"Levothyroxine","dosage":"50 mcg","frequency":"Once daily fasting"}]', 1);

SET FOREIGN_KEY_CHECKS = 1;
