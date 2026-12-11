<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/bootstrap.php';
require_once __DIR__ . '/../services/GroqService.php';

$method = $_SERVER['REQUEST_METHOD'] ?? 'POST';

function detectImageExtension(string $rawBytes): ?string
{
    if (strlen($rawBytes) < 12) {
        return null;
    }
    // PNG signature: 89 50 4E 47 0D 0A 1A 0A
    if (str_starts_with($rawBytes, "\x89PNG\r\n\x1a\n")) {
        return 'png';
    }
    // JPEG signature: FF D8 FF
    if (str_starts_with($rawBytes, "\xFF\xD8\xFF")) {
        return 'jpg';
    }
    // WEBP signature: RIFF....WEBP
    if (substr($rawBytes, 0, 4) === 'RIFF' && substr($rawBytes, 8, 4) === 'WEBP') {
        return 'webp';
    }
    return null;
}

try {
    $pdo = Database::getConnection();
    $userId = resolveSessionUserId($pdo, false);
    if ($userId === null) {
        jsonError('Authentication required.', 401);
    }

    if ($method !== 'POST') {
        jsonError('Method not allowed.', 405);
    }

    $body = getJsonBody();
    $imageBase64 = trim((string) ($body['imageBase64'] ?? ''));
    $ocrText = trim((string) ($body['ocrText'] ?? ''));
    $rawLang = $body['language'] ?? 'en';
    $lang = in_array($rawLang, ['en', 'bn'], true) ? $rawLang : 'en';

    if ($imageBase64 === '') {
        jsonError('Document image data is required.', 422);
    }

    $rawBytes = base64_decode($imageBase64, true);
    if ($rawBytes === false || strlen($rawBytes) === 0) {
        jsonError('Invalid base64 image payload.', 422);
    }
    if (strlen($rawBytes) > 5 * 1024 * 1024) {
        jsonError('Image exceeds 5 MB limit.', 413);
    }

    $ext = detectImageExtension($rawBytes);
    if ($ext === null) {
        jsonError('Unsupported or invalid image file. Only valid PNG, JPEG, or WEBP images are allowed.', 422);
    }

    // Save uploaded scan privately under uploads/prescriptions/ (blocked by uploads/.htaccess)
    $uploadDir = __DIR__ . '/../../uploads/prescriptions';
    if (!is_dir($uploadDir)) {
        @mkdir($uploadDir, 0755, true);
    }
    $safeName = sprintf('u%d_%s_%s.%s', $userId, date('Ymd_His'), bin2hex(random_bytes(4)), $ext);
    @file_put_contents($uploadDir . '/' . $safeName, $rawBytes);

    $documentType = 'prescription';
    $extractedMeds = [];
    $extractedLabs = [];
    $unreadableWarning = '';

    if ($ocrText !== '') {
        try {
            $sysPrompt = <<<PROMPT
You are a medical document extraction parser.
Extract ONLY medications and lab markers explicitly present in the OCR text below. Do NOT invent or hallucinate drugs or values that are not in the text.
Return ONLY a valid JSON object with this exact schema:
{
  "documentType": "prescription" | "lab_report" | "mixed",
  "medications": [
    { "drugName": "Name", "dosage": "e.g. 5 mg", "frequency": "e.g. Once daily in morning", "confidence": "high" | "medium" | "low" }
  ],
  "labMarkers": [
    { "markerName": "Name", "value": "e.g. < 100", "unit": "e.g. mg/dL", "confidence": "high" | "medium" | "low" }
  ],
  "unreadableWarning": "Short note if any text was unclear, or empty string if clear"
}
PROMPT;

            $parsed = GroqService::chatJson([
                ['role' => 'system', 'content' => $sysPrompt],
                ['role' => 'user', 'content' => "OCR text from uploaded medical document:\n" . mb_substr($ocrText, 0, 4000)],
            ], 0.1, 1200);

            if (is_array($parsed)) {
                $documentType = (string) ($parsed['documentType'] ?? 'prescription');
                $extractedMeds = is_array($parsed['medications'] ?? null) ? array_values($parsed['medications']) : [];
                $extractedLabs = is_array($parsed['labMarkers'] ?? null) ? array_values($parsed['labMarkers']) : [];
                $unreadableWarning = (string) ($parsed['unreadableWarning'] ?? '');
            }
        } catch (Throwable $e) {
            $unreadableWarning = $lang === 'bn'
                ? 'স্বয়ংক্রিয় বিশ্লেষণ সাময়িকভাবে অনুপলব্ধ। অনুগ্রহ করে ম্যানুয়ালি তথ্য যাচাই করুন।'
                : 'AI parser temporarily unavailable. Please verify fields manually against your prescription.';
        }
    } else {
        $unreadableWarning = $lang === 'bn'
            ? 'ছবি থেকে স্পষ্ট লেখা পড়া যায়নি। অনুগ্রহ করে আরও পরিষ্কার ও আলোকিত ছবি আপলোড করুন।'
            : 'No legible text could be read from this image. Please upload a clearer, well-lit photo of your prescription or lab report.';
    }

    // Log scan to MySQL prescription_scans table
    $stmt = $pdo->prepare(
        'INSERT INTO prescription_scans (user_id, file_name, ocr_status, extracted_json, imported_to_meds)
         VALUES (?, ?, ?, ?, 0)'
    );
    $stmt->execute([
        $userId,
        $safeName,
        'processed',
        json_encode(['medications' => $extractedMeds, 'labMarkers' => $extractedLabs], JSON_UNESCAPED_UNICODE),
    ]);

    http_response_code(200);
    echo json_encode([
        'scanId'            => (int) $pdo->lastInsertId(),
        'documentType'      => $documentType,
        'medications'       => $extractedMeds,
        'labMarkers'        => $extractedLabs,
        'unreadableWarning' => $unreadableWarning,
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
} catch (Throwable $e) {
    jsonError('Prescription scan temporarily unavailable.', 500);
}
